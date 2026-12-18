use laravel::prelude::*;
use serde::Deserialize;
use serde_json::{Value, json};

use crate::actions::{content, theme};
use crate::http::raw_json;
use crate::models::{DocumentPolicy, User};

#[derive(Deserialize)]
pub struct Autosave {
    base_revision_id: u64,
    content: Value,
}

/// Autosaves the theme editor's unsaved tokens. Called in the background, so it answers with JSON.
pub async fn update(Authenticated(user): Authenticated<User>, request: Request) -> laravel::Result<Json<Value>> {
    user.authorize(DocumentPolicy::design, ()).await?;

    let input: Autosave = raw_json::parse(&request)?;
    let theme = theme::document(&user).await?;
    let copy = content::autosave(&theme, &user, input.base_revision_id, input.content).await?;

    Ok(Json(json!({ "savedAt": copy.updated_at })))
}
