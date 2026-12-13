use laravel::inertia::{self, Page, props};
use laravel::prelude::*;

use crate::actions::content;
use crate::models::{AuthorType, Document, DocumentKind, DocumentPolicy, Revision, User};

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

    Ok(inertia::render(
        "pages/revisions/Show",
        props! { page, revision, author, changes },
    ))
}
