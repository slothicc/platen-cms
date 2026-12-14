use std::collections::BTreeMap;

use laravel::inertia::{self, Page, props};
use laravel::model::update;
use laravel::prelude::*;
use laravel::validation::{InvalidInput, Rule, Rules, ValidatesRequest};
use regex::Regex;
use serde::Deserialize;
use serde_json::{Value, json};

use crate::actions::content::{self, StaleRevision};
use crate::blocks::InvalidContent;
use crate::collections::{Field, FieldKind, RECORD_SCHEMA_VERSION};
use crate::http::{content_errors, raw_json, toast};
use crate::models::{Collection, CollectionPolicy, Document, DocumentKind, DocumentPolicy, Revision, User};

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

    let records = Document::query()
        .filter(Document::collection_id.eq(collection.id))
        .order_by(Document::updated_at.desc())
        .order_by(Document::id)
        .get()
        .await?;

    let can = json!({
        "create": user.can(DocumentPolicy::create, ()).await?,
        "manageCollection": user.can(CollectionPolicy::manage, ()).await?,
    });

    Ok(inertia::render(
        "collections/records/Index",
        props! { collection => summary(&collection), records, can },
    ))
}

pub async fn create(Authenticated(user): Authenticated<User>, collection: Collection) -> laravel::Result<Page> {
    user.authorize(DocumentPolicy::create, ()).await?;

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

    let draft = Revision::find_or_fail(record.draft_revision_id.or_abort(404)?).await?;
    let fields = draft.content.get("fields").cloned().unwrap_or_else(|| json!({}));
    let draft = json!({ "id": draft.id, "number": draft.number, "fields": fields, "createdAt": draft.created_at });

    let relations = relation_options(&collection.schema.fields).await?;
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
                None if error.is::<StaleRevision>() => {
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

/// The records each relation field can point at, keyed by collection handle.
async fn relation_options(fields: &[Field]) -> laravel::Result<BTreeMap<String, Vec<Value>>> {
    let mut targets = Vec::new();
    collect_targets(fields, &mut targets);

    let mut options = BTreeMap::new();
    for handle in targets {
        let Some(target) = Collection::first_where(Collection::handle.eq(&handle)).await? else {
            continue;
        };
        let records = Document::query()
            .filter(Document::collection_id.eq(target.id) & Document::kind.eq(DocumentKind::Record))
            .order_by(Document::title)
            .get()
            .await?
            .into_iter()
            .map(|record| json!({ "id": record.id, "title": record.title }))
            .collect();
        options.insert(handle, records);
    }

    Ok(options)
}

fn collect_targets(fields: &[Field], targets: &mut Vec<String>) {
    for field in fields {
        match &field.kind {
            FieldKind::Relation { collection, .. } if !targets.contains(collection) => {
                targets.push(collection.clone());
            }
            FieldKind::Repeater { fields, .. } | FieldKind::Group { fields } => collect_targets(fields, targets),
            _ => {}
        }
    }
}
