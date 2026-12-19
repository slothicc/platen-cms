use laravel::inertia::{self, Page, props};
use laravel::model::update;
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::validation::{Rule, Rules, ValidatesRequest};
use serde_json::json;

use crate::actions::content::{self, NewDocument};
use crate::actions::{locking, patterns, theme};
use crate::blocks::blank_pattern;
use crate::collections;
use crate::http::{lock_json, toast};
use crate::models::{Collection, Document, DocumentKind, DocumentPolicy, Revision, User, WorkingCopy};

#[laravel::input]
pub struct NewPattern {
    #[validate(required, max_length(255))]
    title: String,
    #[transform(lowercase)]
    #[validate(required, max_length(255), regex(r"\A[a-z0-9]+(-[a-z0-9]+)*\z"))]
    slug: String,
}

impl ValidatesRequest for NewPattern {
    async fn authorize(request: &Request) -> laravel::Result<bool> {
        request.can(DocumentPolicy::design, ()).await
    }

    async fn rules(&self, _request: &Request, rules: Rules) -> laravel::Result<Rules> {
        Ok(rules.field(
            "slug",
            [Rule::unique(Document::slug).filter(Document::kind.eq(DocumentKind::Pattern))],
        ))
    }
}

#[laravel::input]
pub struct PatternSettings {
    #[validate(required, max_length(255))]
    title: String,
    #[transform(lowercase)]
    #[validate(required, max_length(255), regex(r"\A[a-z0-9]+(-[a-z0-9]+)*\z"))]
    slug: String,
}

impl ValidatesRequest for PatternSettings {
    async fn authorize(request: &Request) -> laravel::Result<bool> {
        request.can(DocumentPolicy::design, ()).await
    }

    async fn rules(&self, request: &Request, rules: Rules) -> laravel::Result<Rules> {
        let id: Uuid = request.route("document").and_then(|id| id.parse().ok()).or_abort(404)?;

        Ok(rules.field(
            "slug",
            [Rule::unique(Document::slug)
                .filter(Document::kind.eq(DocumentKind::Pattern))
                .ignore(id)],
        ))
    }
}

pub async fn index(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(DocumentPolicy::design, ()).await?;

    let mut used = patterns::usage().await?;
    let patterns: Vec<_> = patterns::library()
        .await?
        .into_iter()
        .map(|mut pattern| {
            let uses = pattern["id"]
                .as_str()
                .and_then(|id| id.parse::<Uuid>().ok())
                .and_then(|id| used.remove(&id))
                .map_or(0, |pages| pages.len());
            let content = pattern["content"].take();
            pattern["description"] = content["description"].clone();
            pattern["category"] = content["category"].clone();
            pattern["parameters"] = content["parameters"].as_array().map_or(0, Vec::len).into();
            pattern["usedOn"] = uses.into();
            pattern
        })
        .collect();

    let ids: Vec<Uuid> = patterns
        .iter()
        .filter_map(|pattern| pattern["id"].as_str()?.parse().ok())
        .collect();
    let editors = lock_json::editors(&ids).await?;

    let missing_starters = patterns::missing_starters().await?.len();

    Ok(inertia::render(
        "patterns/Index",
        props! { patterns, editors, missingStarters => missing_starters },
    ))
}

pub async fn create(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(DocumentPolicy::design, ()).await?;

    Ok(inertia::render("patterns/Create", props! {}))
}

pub async fn store(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<NewPattern>,
) -> laravel::Result<Redirect> {
    let pattern = content::create_document(
        &user,
        NewDocument {
            kind: DocumentKind::Pattern,
            title: input.title,
            slug: Some(input.slug),
            content: blank_pattern(),
        },
    )
    .await?;

    toast::success(format!("{} has been created.", pattern.title))?;

    Ok(redirect!(edit, &pattern))
}

/// The pattern editor is the page editor, with the pattern's parameters where a page has its settings.
/// Opening it takes the pattern's lock, like a page's.
pub async fn edit(Authenticated(user): Authenticated<User>, pattern: Document) -> laravel::Result<Page> {
    user.authorize(DocumentPolicy::design, ()).await?;
    laravel::abort_unless(pattern.kind == DocumentKind::Pattern, 404)?;

    let lock = lock_json::open(&pattern, &user).await?;
    let pattern = Document::find_or_fail(pattern.id).await?;
    let draft = Revision::find_or_fail(pattern.draft_revision_id.or_abort(404)?).await?;

    let working_copy = match WorkingCopy::query()
        .filter(WorkingCopy::document_id.eq(pattern.id) & WorkingCopy::base_revision_id.eq(draft.id))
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

    let pages: Vec<_> = Document::query()
        .filter(Document::kind.eq(DocumentKind::Page))
        .order_by(Document::title)
        .get()
        .await?
        .into_iter()
        .map(|page| json!({ "id": page.id, "title": page.title, "slug": page.slug }))
        .collect();

    // Bound props read the page a pattern ends up on, so the Pages collection's fields are what they bind to.
    let fields = Collection::pages().await?.schema.fields;
    let relations = collections::relation_options(&fields).await?;
    let used_on = patterns::usage().await?.remove(&pattern.id).unwrap_or_default();

    let draft = json!({ "id": draft.id, "number": draft.number, "content": draft.content });
    let can = json!({ "design": true });

    Ok(inertia::render(
        "pages/Edit",
        props! {
            kind => "pattern",
            page => pattern,
            draft,
            workingCopy => working_copy,
            lock,
            pages,
            fields,
            relations,
            usedOn => used_on,
            patterns => patterns::library().await?,
            siteTheme => theme::site().await?,
            can
        },
    ))
}

/// Saves the pattern's name and handle. These belong to the pattern rather than to a version of its content.
pub async fn update(
    Authenticated(user): Authenticated<User>,
    mut pattern: Document,
    Valid(input): Valid<PatternSettings>,
) -> laravel::Result<Redirect> {
    laravel::abort_unless(pattern.kind == DocumentKind::Pattern, 404)?;
    locking::acquire(&pattern, &user).await?;

    update!(pattern {
        title: input.title,
        slug: Some(input.slug),
    })
    .await?;

    toast::success("Pattern settings saved.")?;

    Ok(redirect!(edit, &pattern))
}

/// A pattern pages still use can't be removed: they would lose what it shows.
pub async fn destroy(Authenticated(user): Authenticated<User>, pattern: Document) -> laravel::Result<Redirect> {
    user.authorize(DocumentPolicy::design, ()).await?;
    laravel::abort_unless(pattern.kind == DocumentKind::Pattern, 404)?;

    let in_use = patterns::usage().await?.contains_key(&pattern.id);
    laravel::abort_if(in_use, 409)?;

    locking::acquire(&pattern, &user).await?;
    let title = pattern.title.clone();
    pattern.delete().await?;

    toast::success(format!("{title} has been removed."))?;

    Ok(redirect!(index))
}
