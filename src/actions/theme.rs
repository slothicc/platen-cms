use serde_json::Value;

use crate::actions::content::{self, NewDocument};
use crate::models::{Document, DocumentKind, Media, Revision, User};
use crate::theme;

/// The site's theme document. A new site has none until someone first opens the theme, which starts it
/// from the default theme, so the editor that does is its author.
pub async fn document(author: &User) -> laravel::Result<Document> {
    if let Some(theme) = existing().await? {
        return Ok(theme);
    }

    let created = content::create_document(
        author,
        NewDocument {
            kind: DocumentKind::Theme,
            title: "Theme".into(),
            slug: Some("theme".into()),
            content: theme::default_content(),
        },
    )
    .await;

    // Someone else may have opened the theme at the same moment...
    match created {
        Ok(theme) => Ok(theme),
        Err(error) => existing().await?.ok_or(error),
    }
}

/// The tokens the admin's editors and previews use: the theme's latest saved version, or the default
/// theme before it has been created.
pub async fn tokens() -> laravel::Result<Value> {
    let draft = match existing().await? {
        Some(theme) => match theme.draft_revision_id {
            Some(id) => Revision::find(id).await?,
            None => None,
        },
        None => None,
    };

    Ok(draft.map_or_else(theme::default_content, |revision| revision.content))
}

/// What editors need to show the theme: its tokens, and the URL of each uploaded font file by media id.
pub async fn site() -> laravel::Result<Value> {
    let tokens = tokens().await?;
    let mut font_files = serde_json::Map::new();

    for (_, id) in theme::font_files(&tokens) {
        if let Some(media) = Media::find(id).await? {
            font_files.insert(id.to_string(), Value::String(media.url().await?));
        }
    }

    Ok(serde_json::json!({ "tokens": tokens, "fontFiles": font_files }))
}

async fn existing() -> laravel::Result<Option<Document>> {
    Document::query()
        .filter(Document::kind.eq(DocumentKind::Theme))
        .first()
        .await
}
