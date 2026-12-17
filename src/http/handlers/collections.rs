use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use serde_json::json;

use crate::collections::Schema;
use crate::http::{content_errors, toast};
use crate::models::{Collection, CollectionPolicy, Document, DocumentKind, User};

#[laravel::input]
#[validate(authorize(CollectionPolicy::manage))]
pub struct NewCollection {
    #[validate(required, max_length(80))]
    name: String,
    #[validate(required, max_length(80))]
    singular_name: String,
    #[transform(lowercase)]
    #[validate(required, regex(r"\A[a-z][a-z0-9_]{0,39}\z"), unique(Collection::handle))]
    handle: String,
    #[validate(regex(r"\A[a-z0-9]+(-[a-z0-9]+)*\z"))]
    icon: Option<String>,
    #[validate(regex(r"\A(/[a-z0-9]+(-[a-z0-9]+)*)+/\{slug\}\z"))]
    route_pattern: Option<String>,
    schema: serde_json::Value,
}

#[laravel::input]
#[validate(authorize(CollectionPolicy::manage))]
pub struct CollectionSettings {
    #[validate(required, max_length(80))]
    name: String,
    #[validate(required, max_length(80))]
    singular_name: String,
    #[validate(regex(r"\A[a-z0-9]+(-[a-z0-9]+)*\z"))]
    icon: Option<String>,
    #[validate(regex(r"\A(/[a-z0-9]+(-[a-z0-9]+)*)+/\{slug\}\z"))]
    route_pattern: Option<String>,
    schema: serde_json::Value,
}

pub async fn index(Authenticated(admin): Authenticated<User>) -> laravel::Result<Page> {
    admin.authorize(CollectionPolicy::manage, ()).await?;

    let mut collections = Vec::new();
    for collection in Collection::query().order_by(Collection::name).get().await? {
        let records = record_count(&collection).await?;
        collections.push(json!({
            "handle": collection.handle,
            "name": collection.name,
            "icon": collection.icon,
            "source": collection.source,
            "fields": collection.schema.fields.len(),
            "records": records,
            "updatedAt": collection.updated_at,
        }));
    }

    Ok(inertia::render("collections/Index", props! { collections }))
}

pub async fn create(Authenticated(admin): Authenticated<User>) -> laravel::Result<Page> {
    admin.authorize(CollectionPolicy::manage, ()).await?;

    let collections = relation_targets().await?;

    Ok(inertia::render("collections/Create", props! { collections }))
}

pub async fn store(Valid(input): Valid<NewCollection>) -> laravel::Result<Redirect> {
    let mut targets = handles().await?;
    targets.push(input.handle.clone());
    let schema = checked_schema(input.schema, &targets)?;

    let collection = create!(Collection {
        handle: input.handle,
        name: input.name,
        singular_name: input.singular_name,
        icon: input.icon,
        route_pattern: input.route_pattern,
        schema,
    })
    .await?;

    toast::success(format!("{} has been created.", collection.name))?;

    Ok(redirect!(edit, &collection))
}

pub async fn edit(Authenticated(admin): Authenticated<User>, collection: Collection) -> laravel::Result<Page> {
    admin.authorize(CollectionPolicy::manage, ()).await?;

    let collections = relation_targets().await?;
    let records = record_count(&collection).await?;
    let can = json!({ "delete": admin.can(CollectionPolicy::delete, &collection).await? && records == 0 });

    Ok(inertia::render(
        "collections/Edit",
        props! { collection, collections, records, can },
    ))
}

/// Changing the schema doesn't rewrite records: values for removed fields stay until a record is next saved.
pub async fn update(mut collection: Collection, Valid(input): Valid<CollectionSettings>) -> laravel::Result<Redirect> {
    let schema = checked_schema(input.schema, &handles().await?)?;
    // Each page has its own address...
    let route_pattern = input.route_pattern.filter(|_| !collection.holds_pages());

    update!(collection {
        name: input.name,
        singular_name: input.singular_name,
        icon: input.icon,
        route_pattern,
        schema,
    })
    .await?;

    toast::success(format!("{} has been saved.", collection.name))?;

    Ok(redirect!(edit, &collection))
}

pub async fn destroy(Authenticated(admin): Authenticated<User>, collection: Collection) -> laravel::Result<Redirect> {
    admin.authorize(CollectionPolicy::delete, &collection).await?;

    let has_records = Document::query()
        .filter(Document::collection_id.eq(collection.id))
        .exists()
        .await?;
    laravel::abort_if(has_records, 409)?;

    let name = collection.name.clone();
    collection.delete().await?;

    toast::success(format!("{name} has been removed."))?;

    Ok(redirect!(index))
}

fn checked_schema(schema: serde_json::Value, targets: &[String]) -> laravel::Result<Schema> {
    let schema = Schema::parse(schema).map_err(|invalid| content_errors::keyed("schema", &invalid))?;
    schema
        .check(targets)
        .map_err(|invalid| content_errors::keyed("schema", &invalid))?;

    Ok(schema)
}

/// The collections relation fields can point at. Pages aren't records, so they can't be related to yet.
async fn handles() -> laravel::Result<Vec<String>> {
    Ok(Collection::query()
        .filter(Collection::handle.ne(Collection::PAGES))
        .get()
        .await?
        .into_iter()
        .map(|collection| collection.handle)
        .collect())
}

/// What relation fields can point at, for the schema builder.
async fn relation_targets() -> laravel::Result<Vec<serde_json::Value>> {
    Ok(Collection::query()
        .filter(Collection::handle.ne(Collection::PAGES))
        .order_by(Collection::name)
        .get()
        .await?
        .into_iter()
        .map(|collection| json!({ "handle": collection.handle, "name": collection.name }))
        .collect())
}

/// How many records a collection has: for Pages, how many pages there are.
async fn record_count(collection: &Collection) -> laravel::Result<u64> {
    let documents = match collection.holds_pages() {
        true => Document::query().filter(Document::kind.eq(DocumentKind::Page)),
        false => Document::query().filter(Document::collection_id.eq(collection.id)),
    };

    documents.count().await
}
