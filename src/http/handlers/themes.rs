use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use serde::Deserialize;
use serde_json::{Value, json};

use crate::actions::content::{self, StaleRevision};
use crate::actions::locking::Locked;
use crate::actions::theme;
use crate::blocks::InvalidContent;
use crate::http::{content_errors, lock_json, raw_json, toast};
use crate::models::{Document, DocumentPolicy, Revision, User, WorkingCopy};

/// The theme's next version. Read from the raw body so the input middleware doesn't trim token values.
#[derive(Deserialize)]
pub struct ThemeChanges {
    base_revision_id: u64,
    content: Value,
}

pub async fn edit(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(DocumentPolicy::design, ()).await?;

    let theme = theme::document(&user).await?;
    let lock = lock_json::open(&theme, &user).await?;
    // Taking over a quiet editor's lock saves their changes as a new version, so read the draft afresh...
    let theme = Document::find_or_fail(theme.id).await?;

    let draft = Revision::find_or_fail(theme.draft_revision_id.or_abort(404)?).await?;
    let working_copy = match WorkingCopy::query()
        .filter(WorkingCopy::document_id.eq(theme.id) & WorkingCopy::base_revision_id.eq(draft.id))
        .first()
        .await?
    {
        Some(copy) => Some(json!({
            "content": copy.content,
            "updatedAt": copy.updated_at,
            "editor": User::find(copy.user_id).await?.map(|editor| editor.name),
            "mine": copy.user_id == user.id,
        })),
        None => None,
    };

    Ok(inertia::render(
        "theme/Edit",
        props! {
            theme => json!({ "id": theme.id }),
            draft => json!({
                "id": draft.id,
                "number": draft.number,
                "content": draft.content,
                "createdAt": draft.created_at,
            }),
            workingCopy => working_copy,
            lock,
            history => content::history(&theme).await?,
        },
    ))
}

/// Saves the theme as a new version.
pub async fn update(Authenticated(user): Authenticated<User>, request: Request) -> laravel::Result<Redirect> {
    user.authorize(DocumentPolicy::design, ()).await?;

    let changes: ThemeChanges = raw_json::parse(&request)?;
    let theme = theme::document(&user).await?;

    let revision = match content::commit_revision(&theme, &user, changes.base_revision_id, changes.content, None).await
    {
        Ok(revision) => revision,
        Err(error) => {
            return Err(match error.downcast_ref::<InvalidContent>() {
                Some(invalid) => content_errors::keyed("content", invalid).into(),
                None if error.is::<StaleRevision>() || error.is::<Locked>() => {
                    let mut errors = laravel::validation::InvalidInput::new();
                    errors.add("content", error.to_string());
                    errors.into()
                }
                None => error,
            });
        }
    };

    match revision {
        Some(revision) => toast::success(format!("Saved version {} of the theme.", revision.number))?,
        None => toast::info("There were no changes to save.")?,
    }

    Ok(redirect!(edit))
}
