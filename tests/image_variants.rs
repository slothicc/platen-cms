use std::io::Cursor;

use app::jobs::MakeImageVariants;
use app::models::{Media, Variant};
use image::{DynamicImage, ImageFormat, RgbImage, RgbaImage};
use laravel::db::Json;
use laravel::storage;
use laravel::testing::prelude::*;

fn png(image: DynamicImage) -> Vec<u8> {
    let mut bytes = Vec::new();
    image.write_to(&mut Cursor::new(&mut bytes), ImageFormat::Png).unwrap();
    bytes
}

async fn stored(path: &'static str, mime_type: &'static str, bytes: Vec<u8>) -> laravel::Result<Media> {
    storage::disk("public")?.put(path, bytes).await?;

    Media::factory()
        .state(move |media, _| media.path(path).mime_type(mime_type))
        .create()
        .await
}

#[laravel::test]
async fn images_get_a_copy_at_each_narrower_width(_app: Application) -> laravel::Result<()> {
    let disk = storage::fake("public")?;
    let media = stored("media/2026/12/wide.png", "image/png", png(RgbImage::new(1800, 900).into())).await?;

    MakeImageVariants { media: media.clone() }.dispatch_sync().await?;

    let media = Media::find_or_fail(media.id).await?;
    assert_eq!((media.width, media.height), (Some(1800), Some(900)));
    assert_eq!(
        media.variants,
        Json(vec![
            Variant { width: 640, height: 320, path: "media/2026/12/wide-640w.jpg".to_owned() },
            Variant { width: 1024, height: 512, path: "media/2026/12/wide-1024w.jpg".to_owned() },
            Variant { width: 1600, height: 800, path: "media/2026/12/wide-1600w.jpg".to_owned() },
        ])
    );
    for variant in media.variants.iter() {
        disk.assert_exists(&variant.path).await;
    }

    Ok(())
}

#[laravel::test]
async fn transparent_images_keep_their_transparency(_app: Application) -> laravel::Result<()> {
    storage::fake("public")?;
    let media = stored("media/logo.png", "image/png", png(RgbaImage::new(800, 400).into())).await?;

    MakeImageVariants { media: media.clone() }.dispatch_sync().await?;

    let media = Media::find_or_fail(media.id).await?;
    assert_eq!(media.variants.iter().map(|variant| variant.path.as_str()).collect::<Vec<_>>(), ["media/logo-640w.png"]);

    Ok(())
}

#[laravel::test]
async fn small_animated_and_broken_images_keep_just_the_original(_app: Application) -> laravel::Result<()> {
    storage::fake("public")?;
    let small = stored("media/small.png", "image/png", png(RgbImage::new(400, 300).into())).await?;
    let gif = stored("media/spinner.gif", "image/gif", b"GIF89a".to_vec()).await?;
    let broken = stored("media/broken.jpg", "image/jpeg", b"not really a jpeg".to_vec()).await?;

    for media in [small, gif, broken] {
        MakeImageVariants { media: media.clone() }.dispatch_sync().await?;
        assert!(Media::find_or_fail(media.id).await?.variants.is_empty(), "{} has variants", media.path);
    }

    Ok(())
}
