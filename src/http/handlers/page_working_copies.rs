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
    authorize(&user, &page).await?;

    let input: Autosave = raw_json::parse(&request)?;
    let copy = content::autosave(&page, &user, input.base_revision_id, input.content).await?;

    Ok(Json(json!({ "savedAt": copy.updated_at })))
}

/// Pages are edited by anyone who can edit; patterns, which every page may use, by designers.
pub(super) async fn authorize(user: &User, document: &Document) -> laravel::Result<()> {
    match document.kind {
        DocumentKind::Page => user.authorize(DocumentPolicy::update, document).await,
        DocumentKind::Pattern => user.authorize(DocumentPolicy::design, ()).await,
        _ => laravel::abort_unless(false, 404),
    }
}
