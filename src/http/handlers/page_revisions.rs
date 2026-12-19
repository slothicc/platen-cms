use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::validation::InvalidInput;
use serde::Deserialize;
use serde_json::Value;

use crate::actions::content::{self, StaleRevision};
use crate::actions::locking::Locked;
use crate::actions::{patterns as pattern_library, theme};
use crate::blocks::InvalidContent;
use crate::http::{
    content_errors,
    handlers::{page_working_copies, pages, patterns},
    raw_json, toast,
};
use crate::models::{AuthorType, Collection, Document, DocumentKind, DocumentPolicy, Revision, User};

#[derive(Deserialize)]
pub struct NewRevision {
    base_revision_id: u64,
    content: Value,
    #[serde(default)]
    message: Option<String>,
}

/// Saves the editor's content as the page's next version.
pub async fn store(
    Authenticated(user): Authenticated<User>,
    page: Document,
    request: Request,
) -> laravel::Result<Redirect> {
    page_working_copies::authorize(&user, &page).await?;

    let input: NewRevision = raw_json::parse(&request)?;
    let message = input
        .message
        .map(|message| message.trim().to_owned())
        .filter(|message| !message.is_empty());

    if message.as_ref().is_some_and(|message| message.chars().count() > 255) {
        let mut errors = InvalidInput::new();
        errors.add("message", "The message must be at most 255 characters.");
        return Err(errors.into());
    }

    match content::commit_revision(&page, &user, input.base_revision_id, input.content, message).await {
        Ok(Some(revision)) => toast::success(format!("Saved version {}.", revision.number))?,
        Ok(None) => toast::info("There were no changes to save.")?,
        Err(error) if error.is::<StaleRevision>() || error.is::<InvalidContent>() || error.is::<Locked>() => {
            return Err(content_errors(error).into());
        }
        Err(error) => return Err(error),
    }

    match page.kind {
        DocumentKind::Pattern => Ok(redirect!(patterns::edit, &page)),
        _ => Ok(redirect!(pages::edit, &page)),
    }
}

/// Shows content problems on the editor's form, keyed by their path (`content.blocks.0.props.level`).
fn content_errors(error: laravel::Error) -> InvalidInput {
    match error.downcast_ref::<InvalidContent>() {
        Some(invalid) => content_errors::keyed("content", invalid),
        None => {
            let mut errors = InvalidInput::new();
            errors.add("content", error.to_string());
            errors
        }
    }
}

pub async fn show(
    Authenticated(user): Authenticated<User>,
    page: Document,
    revision: Revision,
) -> laravel::Result<Page> {
    user.authorize(DocumentPolicy::view_any, ()).await?;
    laravel::abort_unless(page.kind == DocumentKind::Page, 404)?;

    let changes = content::changes(&revision).await?;

    let author = match revision.author_type {
        AuthorType::User => User::find(revision.author_id).await?.map(|author| author.name),
        AuthorType::Agent => None,
    };

    // For the preview: the names of the page's fields, shown where bound props have no value.
    let fields = Collection::pages().await?.schema.fields;

    Ok(inertia::render(
        "pages/revisions/Show",
        props! { page, revision, author, changes, fields, patterns => pattern_library::library().await?, siteTheme => theme::site().await? },
    ))
}
