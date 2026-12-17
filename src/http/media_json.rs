//! How a media item is described to the admin: the library, the picker and block previews.

use laravel::storage;
use serde_json::{Value, json};

use crate::models::Media;

pub async fn summary(media: &Media) -> laravel::Result<Value> {
    let disk = storage::disk(&media.disk)?;
    let mut variants = Vec::new();
    for variant in media.variants.iter() {
        variants.push(json!({ "width": variant.width, "height": variant.height, "url": disk.url(&variant.path).await? }));
    }

    Ok(json!({
        "id": media.id,
        "url": disk.url(&media.path).await?,
        "filename": media.filename,
        "mimeType": media.mime_type,
        "kind": media.kind(),
        "size": media.size,
        "width": media.width,
        "height": media.height,
        "alt": media.alt,
        "caption": media.caption,
        "focalPoint": media.focal_point,
        "variants": variants,
        "createdAt": media.created_at,
    }))
}
