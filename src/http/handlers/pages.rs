use laravel::inertia::{self, Page, props};
use laravel::model::update;
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::validation::{Rule, Rules, ValidatesRequest};
use serde_json::json;

use crate::actions::content::{self, NewDocument};
use crate::actions::{locking, patterns, theme};
use crate::collections;
use crate::http::{lock_json, toast};
use crate::models::{Collection, Document, DocumentKind, DocumentPolicy, Revision, User, WorkingCopy};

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

#[laravel::input]
pub struct PageSettings {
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

impl ValidatesRequest for PageSettings {
    async fn authorize(request: &Request) -> laravel::Result<bool> {
        let page: Document = request.model("document").await?;

        request.can(DocumentPolicy::update, &page).await
    }

    async fn rules(&self, request: &Request, rules: Rules) -> laravel::Result<Rules> {
        let id: Uuid = request.route("document").and_then(|id| id.parse().ok()).or_abort(404)?;

        Ok(rules.field(
            "slug",
            [Rule::unique(Document::slug)
                .filter(Document::kind.eq(DocumentKind::Page))
                .ignore(id)],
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

    let ids: Vec<_> = pages.iter().map(|page| page.id).collect();
    let editors = lock_json::editors(&ids).await?;
    let can = json!({ "create": user.can(DocumentPolicy::create, ()).await? });

    Ok(inertia::render("pages/Index", props! { pages, editors, can }))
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

    let editor = locking::holders(&[page.id])
        .await?
        .pop()
        .map(|holder| json!({ "id": holder.user_id, "name": holder.name }));
    let can = json!({ "update": user.can(DocumentPolicy::update, &page).await? });

    Ok(inertia::render(
        "pages/Show",
        props! { page, history, workingCopy => working_copy, editor, can },
    ))
}

/// The page editor. Opening it takes the page's lock; while someone else has it, the page is shown read-only.
/// It opens on the unsaved working copy when there is one for the current draft.
pub async fn edit(Authenticated(user): Authenticated<User>, page: Document) -> laravel::Result<Page> {
    user.authorize(DocumentPolicy::update, &page).await?;
    laravel::abort_unless(page.kind == DocumentKind::Page, 404)?;

    let lock = lock_json::open(&page, &user).await?;
    // Taking over a quiet editor's lock saves their changes as a new version, so read the draft afresh...
    let page = Document::find_or_fail(page.id).await?;

    let draft = Revision::find_or_fail(page.draft_revision_id.or_abort(404)?).await?;

    let working_copy = match WorkingCopy::query()
        .filter(WorkingCopy::document_id.eq(page.id) & WorkingCopy::base_revision_id.eq(draft.id))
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

    // What links on the page can point to.
    let pages: Vec<_> = Document::query()
        .filter(Document::kind.eq(DocumentKind::Page))
        .order_by(Document::title)
        .get()
        .await?
        .into_iter()
        .map(|page| json!({ "id": page.id, "title": page.title, "slug": page.slug }))
        .collect();

    // The fields every page has, from the Pages collection, and what their relations can point at.
    let fields = Collection::pages().await?.schema.fields;
    let relations = collections::relation_options(&fields).await?;

    let draft = json!({ "id": draft.id, "number": draft.number, "content": draft.content });
    let can = json!({ "design": user.can(DocumentPolicy::design, ()).await? });

    Ok(inertia::render(
        "pages/Edit",
        props! {
            page,
            draft,
            workingCopy => working_copy,
            lock,
            pages,
            fields,
            relations,
            patterns => patterns::library().await?,
            siteTheme => theme::site().await?,
            can
        },
    ))
}

/// Saves the page's title and address. These belong to the page rather than to a version of its content,
/// but only its editor may change them.
pub async fn update(
    Authenticated(user): Authenticated<User>,
    mut page: Document,
    Valid(input): Valid<PageSettings>,
) -> laravel::Result<Redirect> {
    laravel::abort_unless(page.kind == DocumentKind::Page, 404)?;
    locking::acquire(&page, &user).await?;

    update!(page {
        title: input.title,
        slug: Some(input.slug),
    })
    .await?;

    toast::success("Page settings saved.")?;

    Ok(redirect!(edit, &page))
}
