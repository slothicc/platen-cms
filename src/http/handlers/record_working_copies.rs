use laravel::prelude::*;
use serde::Deserialize;
use serde_json::{Value, json};

use crate::actions::content;
use crate::collections::RECORD_SCHEMA_VERSION;
use crate::http::raw_json;
use crate::models::{Collection, Document, DocumentPolicy, User};

#[derive(Deserialize)]
pub struct Autosave {
    base_revision_id: u64,
    fields: Value,
}

/// Autosaves the record form's unsaved fields. Called in the background, so it answers with JSON.
pub async fn update(
    Authenticated(user): Authenticated<User>,
    _collection: Collection,
    record: Document,
    request: Request,
) -> laravel::Result<Json<Value>> {
    user.authorize(DocumentPolicy::update, &record).await?;

    let input: Autosave = raw_json::parse(&request)?;
    let content = json!({ "schema_version": RECORD_SCHEMA_VERSION, "fields": input.fields });
    let copy = content::autosave(&record, &user, input.base_revision_id, content).await?;

    Ok(Json(json!({ "savedAt": copy.updated_at })))
}
