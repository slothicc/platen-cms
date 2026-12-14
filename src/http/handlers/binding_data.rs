use std::collections::HashMap;

use laravel::prelude::*;
use serde_json::{Value, json};

use crate::models::{Collection, Document, DocumentPolicy, Revision, User};

/// Enough records to preview any `repeat`, whose limit is at most 100, with room for its filter.
const PREVIEW_RECORDS: u64 = 500;

/// A collection's fields and records, for previewing the blocks that bind to it. Previews show each
/// record's latest version, so editors see their changes before publishing them.
pub async fn show(Authenticated(user): Authenticated<User>, collection: Collection) -> laravel::Result<Json<Value>> {
    user.authorize(DocumentPolicy::view_any, ()).await?;

    let documents = Document::query()
        .filter(Document::collection_id.eq(collection.id))
        .order_by(Document::title)
        .limit(PREVIEW_RECORDS)
        .get()
        .await?;
    let mut drafts: HashMap<u64, Value> = Revision::query()
        .filter(Revision::id.is_in(documents.iter().filter_map(|document| document.draft_revision_id)))
        .get()
        .await?
        .into_iter()
        .map(|revision| (revision.id, revision.content))
        .collect();

    let records: Vec<_> = documents
        .into_iter()
        .map(|document| {
            let fields = document
                .draft_revision_id
                .and_then(|id| drafts.remove(&id))
                .and_then(|content| content.get("fields").cloned())
                .unwrap_or_else(|| json!({}));
            let url = collection
                .route_pattern
                .as_ref()
                .zip(document.slug.as_ref())
                .map(|(pattern, slug)| pattern.replace("{slug}", slug));

            json!({
                "id": document.id,
                "title": document.title,
                "slug": document.slug,
                "url": url,
                "createdAt": document.created_at,
                "updatedAt": document.updated_at,
                "fields": fields,
            })
        })
        .collect();

    Ok(Json(json!({
        "collection": {
            "handle": collection.handle,
            "name": collection.name,
            "singularName": collection.singular_name,
            "fields": collection.schema.fields,
        },
        "records": records,
    })))
}
