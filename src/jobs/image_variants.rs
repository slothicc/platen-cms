use std::io::Cursor;

use image::codecs::jpeg::JpegEncoder;
use image::imageops::FilterType;
use image::{DynamicImage, ImageDecoder, ImageFormat, ImageReader};
use laravel::db::Json;
use laravel::model::update;
use laravel::queue::{Queueable, job};
use laravel::{storage, task};

use crate::models::{Media, Variant};

/// The widths responsive images are copied at. Only those narrower than the original are made.
pub const VARIANT_WIDTHS: [u32; 4] = [640, 1024, 1600, 2400];

const JPEG_QUALITY: u8 = 82;
const MAX_ORIGINAL: u64 = 64 * 1024 * 1024;

/// Makes the smaller copies of an uploaded image that `srcset` offers, so phones don't download the
/// original. Copies are JPEGs, or PNGs for images with transparency. Animated GIFs are left alone.
#[derive(Queueable)]
pub struct MakeImageVariants {
    pub media: Media,
}

struct Resized {
    width: u32,
    height: u32,
    extension: &'static str,
    bytes: Vec<u8>,
}

#[job]
impl MakeImageVariants {
    async fn handle(self) -> laravel::Result<()> {
        let mut media = self.media;
        if !resizable(&media.mime_type) {
            return Ok(());
        }

        let disk = storage::disk(&media.disk)?;
        let original = disk.get_with_limit(&media.path, MAX_ORIGINAL).await?;
        let made = task::spawn_blocking(move || resize(&original)).await?;

        // Trying again can't fix a file that doesn't decode, so it keeps just its original...
        let (width, height, copies) = match made {
            Ok(made) => made,
            Err(error) => {
                tracing::warn!(media = media.id, %error, "Image variants could not be made");
                return Ok(());
            }
        };

        let stem = media.path.rsplit_once('.').map_or(media.path.as_str(), |(stem, _)| stem).to_owned();
        let mut variants = Vec::new();
        for copy in copies {
            let path = format!("{stem}-{}w.{}", copy.width, copy.extension);
            disk.put(&path, copy.bytes).await?;
            variants.push(Variant { width: copy.width, height: copy.height, path });
        }

        update!(media {
            width: i32::try_from(width).ok(),
            height: i32::try_from(height).ok(),
            variants: Json(variants),
        })
        .await?;

        Ok(())
    }
}

fn resizable(mime_type: &str) -> bool {
    matches!(mime_type, "image/jpeg" | "image/png" | "image/webp")
}

/// The image's upright size and its copies. Photos are turned upright first, as their EXIF data asks.
fn resize(original: &[u8]) -> image::ImageResult<(u32, u32, Vec<Resized>)> {
    let mut decoder = ImageReader::new(Cursor::new(original)).with_guessed_format()?.into_decoder()?;
    let orientation = decoder.orientation()?;
    let mut image = DynamicImage::from_decoder(decoder)?;
    image.apply_orientation(orientation);

    let copies = VARIANT_WIDTHS
        .into_iter()
        .filter(|&width| width < image.width())
        .map(|width| encode(&image.resize(width, u32::MAX, FilterType::Lanczos3)))
        .collect::<image::ImageResult<_>>()?;

    Ok((image.width(), image.height(), copies))
}

fn encode(image: &DynamicImage) -> image::ImageResult<Resized> {
    let mut bytes = Vec::new();
    let extension = if image.color().has_alpha() {
        image.write_to(&mut Cursor::new(&mut bytes), ImageFormat::Png)?;
        "png"
    } else {
        image.to_rgb8().write_with_encoder(JpegEncoder::new_with_quality(&mut bytes, JPEG_QUALITY))?;
        "jpg"
    };

    Ok(Resized { width: image.width(), height: image.height(), extension, bytes })
}
