use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::validation::{Rule, Rules, ValidatesRequest};
use serde_json::json;

use crate::actions::content::{self, NewDocument};
use crate::http::toast;
use crate::models::{Document, DocumentKind, DocumentPolicy, User, WorkingCopy};

#[laravel::input]
pub struct NewPage {
    #[validate(required, max_length(255))]
    title: String,
    #[transform(lowercase)]
    #[validate(
        required,
        max_length(255),
        regex(r"\A[a-z0-9]+(-[a-z0-9]+)*(/[a-z0-9]+(-[a-z0-9]+)*)*\z")
    )]
    slug: String,
}

impl ValidatesRequest for NewPage {
    async fn authorize(request: &Request) -> laravel::Result<bool> {
        request.can(DocumentPolicy::create, ()).await
    }

    async fn rules(&self, _request: &Request, rules: Rules) -> laravel::Result<Rules> {
        Ok(rules.field(
            "slug",
            [Rule::unique(Document::slug).filter(Document::kind.eq(DocumentKind::Page))],
        ))
    }
}

pub async fn index(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(DocumentPolicy::view_any, ()).await?;

    let pages = Document::query()
        .filter(Document::kind.eq(DocumentKind::Page))
        .order_by(Document::updated_at.desc())
        .order_by(Document::id)
        .get()
        .await?;

    let can = json!({ "create": user.can(DocumentPolicy::create, ()).await? });

    Ok(inertia::render("pages/Index", props! { pages, can }))
}

pub async fn create(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(DocumentPolicy::create, ()).await?;

    Ok(inertia::render("pages/Create", props! {}))
}

pub async fn store(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<NewPage>,
) -> laravel::Result<Redirect> {
    let page = content::create_document(
        &user,
        NewDocument {
            kind: DocumentKind::Page,
            title: input.title,
            slug: Some(input.slug),
            content: content::blank_page(),
        },
    )
    .await?;

    toast::success(format!("{} has been created.", page.title))?;

    Ok(redirect!(show, &page))
}

pub async fn show(Authenticated(user): Authenticated<User>, page: Document) -> laravel::Result<Page> {
    user.authorize(DocumentPolicy::view_any, ()).await?;
    laravel::abort_unless(page.kind == DocumentKind::Page, 404)?;

    let history = content::history(&page).await?;

    let working_copy = match WorkingCopy::query()
        .filter(WorkingCopy::document_id.eq(page.id))
        .first()
        .await?
    {
        Some(copy) => Some(json!({
            "editor": User::find(copy.user_id).await?.map(|editor| editor.name),
            "updatedAt": copy.updated_at,
        })),
        None => None,
    };

    Ok(inertia::render(
        "pages/Show",
        props! { page, history, workingCopy => working_copy },
    ))
}
