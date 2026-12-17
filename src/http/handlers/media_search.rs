use laravel::prelude::*;
use serde::Serialize;
use serde_json::{Value, json};

use crate::http::media_json;
use crate::models::{Media, MediaKind, MediaPolicy, User};

#[laravel::query]
#[derive(Serialize)]
pub struct MediaSearch {
    #[validate(max_length(100))]
    q: Option<String>,
    kind: Option<MediaKind>,
    /// Comma-separated ids, to look up items already chosen rather than search.
    ids: Option<String>,
}

/// The library as JSON, for the media picker and for previews that show chosen files.
pub async fn index(
    Authenticated(user): Authenticated<User>,
    Query(search): Query<MediaSearch>,
) -> laravel::Result<Json<Value>> {
    user.authorize(MediaPolicy::view_any, ()).await?;

    if let Some(ids) = &search.ids {
        let ids: Vec<u64> = ids.split(',').filter_map(|id| id.trim().parse().ok()).take(100).collect();
        let mut data = Vec::new();
        for media in Media::query().filter(Media::id.is_in(ids)).get().await? {
            data.push(media_json::summary(&media).await?);
        }

        return Ok(Json(json!({ "data": data })));
    }

    let found = Media::query()
        .filter(search.q.as_ref().map(|q| Media::filename.contains(q) | Media::alt.contains(q)))
        .filter(search.kind.map(|kind| Media::mime_type.starts_with(kind.mime_prefix())))
        .order_by(Media::created_at.desc())
        .order_by(Media::id.desc())
        .paginate(30)
        .await?
        .appends(&search);

    let mut data = Vec::new();
    for media in found.items() {
        data.push(media_json::summary(media).await?);
    }
    let mut page = serde_json::to_value(&found)?;
    page["data"] = Value::Array(data);

    Ok(Json(page))
}
