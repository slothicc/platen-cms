use laravel::prelude::*;
use serde::Deserialize;
use serde_json::{Value, json};

use crate::actions::content;
use crate::http::raw_json;
use crate::models::{Document, DocumentKind, DocumentPolicy, User};

#[derive(Deserialize)]
pub struct Autosave {
    base_revision_id: u64,
    content: Value,
}

/// Autosaves the editor's unsaved content. Called in the background, so it answers with JSON.
pub async fn update(
    Authenticated(user): Authenticated<User>,
    page: Document,
    request: Request,
) -> laravel::Result<Json<Value>> {
    user.authorize(DocumentPolicy::update, &page).await?;
    laravel::abort_unless(page.kind == DocumentKind::Page, 404)?;

    let input: Autosave = raw_json::parse(&request)?;
    let copy = content::autosave(&page, &user, input.base_revision_id, input.content).await?;

    Ok(Json(json!({ "savedAt": copy.updated_at })))
}
