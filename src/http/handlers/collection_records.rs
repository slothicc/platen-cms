use laravel::inertia::{self, Page, props};
use laravel::model::update;
use laravel::prelude::*;
use laravel::validation::{InvalidInput, Rule, Rules, ValidatesRequest};
use regex::Regex;
use serde::Deserialize;
use serde_json::{Value, json};

use crate::actions::content::{self, StaleRevision};
use crate::actions::locking::Locked;
use crate::blocks::InvalidContent;
use crate::collections::{self, RECORD_SCHEMA_VERSION};
use crate::http::{content_errors, lock_json, raw_json, toast};
use crate::models::{
    Collection, CollectionPolicy, Document, DocumentKind, DocumentPolicy, Revision, User, WorkingCopy,
};

const SLUG: &str = r"\A[a-z0-9]+(-[a-z0-9]+)*\z";

#[laravel::input]
pub struct NewRecord {
    #[validate(required, max_length(255))]
    title: String,
    #[transform(lowercase)]
    #[validate(required, max_length(255), regex(r"\A[a-z0-9]+(-[a-z0-9]+)*\z"))]
    slug: String,
}

impl ValidatesRequest for NewRecord {
    async fn authorize(request: &Request) -> laravel::Result<bool> {
        request.can(DocumentPolicy::create, ()).await
    }

    async fn rules(&self, request: &Request, rules: Rules) -> laravel::Result<Rules> {
        let collection: Collection = request.model("collection").await?;

        Ok(rules.field(
            "slug",
            [Rule::unique(Document::slug).filter(Document::collection_id.eq(collection.id))],
        ))
    }
}

/// A record's next version. Read from the raw body, because the input middleware trims strings and would
/// eat the spaces around formatted words in rich text.
#[derive(Deserialize)]
pub struct RecordChanges {
    base_revision_id: u64,
    title: String,
    slug: String,
    fields: Value,
}

pub async fn index(Authenticated(user): Authenticated<User>, collection: Collection) -> laravel::Result<Page> {
    user.authorize(DocumentPolicy::view_any, ()).await?;
    // Pages are edited in the page editor, not as records...
    laravel::abort_if(collection.holds_pages(), 404)?;

    let records = Document::query()
        .filter(Document::collection_id.eq(collection.id))
        .order_by(Document::updated_at.desc())
        .order_by(Document::id)
        .get()
        .await?;

    let ids: Vec<_> = records.iter().map(|record| record.id).collect();
    let editors = lock_json::editors(&ids).await?;
    let can = json!({
        "create": user.can(DocumentPolicy::create, ()).await?,
        "manageCollection": user.can(CollectionPolicy::manage, ()).await?,
    });

    Ok(inertia::render(
        "collections/records/Index",
        props! { collection => summary(&collection), records, editors, can },
    ))
}

pub async fn create(Authenticated(user): Authenticated<User>, collection: Collection) -> laravel::Result<Page> {
    user.authorize(DocumentPolicy::create, ()).await?;
    laravel::abort_if(collection.holds_pages(), 404)?;

    Ok(inertia::render(
        "collections/records/Create",
        props! { collection => summary(&collection) },
    ))
}

pub async fn store(
    Authenticated(user): Authenticated<User>,
    collection: Collection,
    Valid(input): Valid<NewRecord>,
) -> laravel::Result<Redirect> {
    laravel::abort_if(collection.holds_pages(), 404)?;
    let record = content::create_record(&user, &collection, input.title, input.slug).await?;

    toast::success(format!("{} has been created.", record.title))?;

    Ok(redirect!(edit, &collection, &record))
}

pub async fn edit(
    Authenticated(user): Authenticated<User>,
    collection: Collection,
    record: Document,
) -> laravel::Result<Page> {
    user.authorize(DocumentPolicy::update, &record).await?;

    let lock = lock_json::open(&record, &user).await?;
    // Taking over a quiet editor's lock saves their changes as a new version, so read the draft afresh...
    let record = Document::find_or_fail(record.id).await?;

    let draft = Revision::find_or_fail(record.draft_revision_id.or_abort(404)?).await?;
    let working_copy = match WorkingCopy::query()
        .filter(WorkingCopy::document_id.eq(record.id) & WorkingCopy::base_revision_id.eq(draft.id))
        .first()
        .await?
    {
        Some(copy) => Some(json!({
            "fields": fields_of(&copy.content),
            "updatedAt": copy.updated_at,
            "editor": User::find(copy.user_id).await?.map(|editor| editor.name),
            "mine": copy.user_id == user.id,
        })),
        None => None,
    };
    let draft = json!({
        "id": draft.id,
        "number": draft.number,
        "fields": fields_of(&draft.content),
        "createdAt": draft.created_at,
    });

    let relations = collections::relation_options(&collection.schema.fields).await?;
    let history = content::history(&record).await?;
    let pages: Vec<_> = Document::query()
        .filter(Document::kind.eq(DocumentKind::Page))
        .order_by(Document::title)
        .get()
        .await?
        .into_iter()
        .map(|page| json!({ "id": page.id, "title": page.title, "slug": page.slug }))
        .collect();

    Ok(inertia::render(
        "collections/records/Edit",
        props! {
            collection => json!({
                "handle": collection.handle,
                "name": collection.name,
                "singularName": collection.singular_name,
                "routePattern": collection.route_pattern,
                "schema": collection.schema,
            }),
            record => json!({ "id": record.id, "title": record.title, "slug": record.slug }),
            draft,
            workingCopy => working_copy,
            lock,
            relations,
            pages,
            history,
        },
    ))
}

/// Saves the record's title and address, and its fields as a new version.
pub async fn update(
    Authenticated(user): Authenticated<User>,
    collection: Collection,
    mut record: Document,
    request: Request,
) -> laravel::Result<Redirect> {
    user.authorize(DocumentPolicy::update, &record).await?;

    let changes: RecordChanges = raw_json::parse(&request)?;
    let title = changes.title.trim().to_owned();
    let slug = changes.slug.trim().to_lowercase();
    check_identity(&collection, &record, &title, &slug).await?;

    let content = json!({ "schema_version": RECORD_SCHEMA_VERSION, "fields": changes.fields });
    let revision = match content::commit_revision(&record, &user, changes.base_revision_id, content, None).await {
        Ok(revision) => revision,
        Err(error) => {
            return Err(match error.downcast_ref::<InvalidContent>() {
                Some(invalid) => content_errors::keyed("content", invalid).into(),
                None if error.is::<StaleRevision>() || error.is::<Locked>() => {
                    let mut errors = InvalidInput::new();
                    errors.add("content", error.to_string());
                    errors.into()
                }
                None => error,
            });
        }
    };

    let renamed = record.title != title || record.slug.as_deref() != Some(slug.as_str());
    if renamed {
        update!(record {
            title: title,
            slug: Some(slug),
        })
        .await?;
    }

    match (revision, renamed) {
        (Some(revision), _) => toast::success(format!("Saved version {}.", revision.number))?,
        (None, true) => toast::success("Saved.")?,
        (None, false) => toast::info("There were no changes to save.")?,
    }

    Ok(redirect!(edit, &collection, &record))
}

fn fields_of(content: &Value) -> Value {
    content.get("fields").cloned().unwrap_or_else(|| json!({}))
}

fn summary(collection: &Collection) -> Value {
    json!({
        "handle": collection.handle,
        "name": collection.name,
        "singularName": collection.singular_name,
        "icon": collection.icon,
        "routePattern": collection.route_pattern,
    })
}

async fn check_identity(collection: &Collection, record: &Document, title: &str, slug: &str) -> laravel::Result<()> {
    let mut errors = InvalidInput::new();

    if title.is_empty() || title.chars().count() > 255 {
        errors.add("title", "The title must be 1 to 255 characters.");
    }

    if !Regex::new(SLUG).unwrap().is_match(slug) || slug.len() > 255 {
        errors.add("slug", "Use lowercase letters, numbers and dashes.");
    } else if Document::query()
        .filter(Document::collection_id.eq(collection.id) & Document::slug.eq(slug) & Document::id.ne(record.id))
        .exists()
        .await?
    {
        errors.add("slug", "Another record in this collection already uses this address.");
    }

    match errors.is_empty() {
        true => Ok(()),
        false => Err(errors.into()),
    }
}
