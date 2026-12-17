use app::actions::content;
use app::blocks::InvalidContent;
use app::collections::{self, Schema};
use app::models::{Collection, CollectionSource, DocumentKind, Revision, User};
use laravel::testing::prelude::*;
use serde_json::{Value, json};

fn schema(fields: Value) -> Schema {
    Schema::parse(json!({ "fields": fields })).expect("the schema should be readable")
}

fn schema_problems(fields: Value, collections: &[&str]) -> Vec<String> {
    let collections: Vec<String> = collections.iter().map(|handle| handle.to_string()).collect();

    schema(fields)
        .check(&collections)
        .expect_err("the schema should be invalid")
        .errors
        .into_iter()
        .map(|error| error.path)
        .collect()
}

fn record(fields: Value) -> Value {
    json!({ "schema_version": 1, "fields": fields })
}

fn record_problems(schema: &Schema, fields: Value) -> Vec<String> {
    collections::validate(schema, &record(fields))
        .expect_err("the record should be invalid")
        .errors
        .into_iter()
        .map(|error| error.path)
        .collect()
}

fn team() -> Schema {
    schema(json!([
        { "handle": "role", "label": "Role", "type": "text", "required": true, "max_length": 40 },
        { "handle": "bio", "label": "Bio", "type": "rich_text" },
        { "handle": "years", "label": "Years", "type": "number", "integer": true, "min": 0 },
        { "handle": "lead", "label": "Team lead", "type": "boolean" },
        { "handle": "joined", "label": "Joined", "type": "date" },
        { "handle": "department", "label": "Department", "type": "select", "options": [
            { "value": "design", "label": "Design" }, { "value": "engineering", "label": "Engineering" },
        ] },
        { "handle": "photo", "label": "Photo", "type": "media" },
        { "handle": "website", "label": "Website", "type": "link" },
        { "handle": "links", "label": "Links", "type": "repeater", "max": 2, "fields": [
            { "handle": "label", "label": "Label", "type": "text", "required": true },
            { "handle": "href", "label": "Address", "type": "link", "required": true },
        ] },
        { "handle": "office", "label": "Office", "type": "group", "fields": [
            { "handle": "city", "label": "City", "type": "text" },
        ] },
    ]))
}

#[test]
fn schemas_need_usable_unique_handles_and_sensible_settings() {
    assert_eq!(
        schema_problems(
            json!([
                { "handle": "Name", "label": "Name", "type": "text" },
                { "handle": "title", "label": "Title", "type": "text" },
                { "handle": "body", "label": "Body", "type": "rich_text" },
                { "handle": "body", "label": "", "type": "rich_text" },
                { "handle": "size", "label": "Size", "type": "number", "min": 5, "max": 1 },
                { "handle": "colour", "label": "Colour", "type": "select", "options": [] },
                { "handle": "author", "label": "Author", "type": "relation", "collection": "people" },
                { "handle": "faq", "label": "FAQ", "type": "repeater", "fields": [] },
            ]),
            &["posts"],
        ),
        [
            "/fields/0/handle",
            "/fields/1/handle",
            "/fields/3/handle",
            "/fields/3/label",
            "/fields/4/max",
            "/fields/5/options",
            "/fields/6/collection",
            "/fields/7/fields",
        ]
    );
}

#[test]
fn groups_and_repeaters_nest_at_most_three_deep() {
    let leaf = json!({ "handle": "leaf", "label": "Leaf", "type": "text" });
    let group = |fields: Value| json!({ "handle": "group", "label": "Group", "type": "group", "fields": [fields] });

    assert!(schema(json!([group(group(leaf.clone()))])).check(&[]).is_ok());
    assert_eq!(
        schema_problems(json!([group(group(group(leaf)))]), &[]),
        ["/fields/0/fields/0/fields/0/fields"]
    );
}

#[test]
fn unknown_field_types_are_reported() {
    let error = Schema::parse(json!({ "fields": [{ "handle": "x", "label": "X", "type": "colour" }] })).unwrap_err();
    assert_eq!(error.errors[0].path, "");
}

#[test]
fn a_complete_record_is_valid() {
    let content = record(json!({
        "role": "Designer",
        "bio": { "type": "doc", "content": [{ "type": "paragraph", "content": [{ "type": "text", "text": "Hi" }] }] },
        "years": 4,
        "lead": false,
        "joined": "2024-03-01",
        "department": "design",
        "photo": 12,
        "website": "https://example.com",
        "links": [{ "label": "GitHub", "href": "https://github.com/example" }],
        "office": { "city": "Sydney" },
    }));

    let references = collections::validate(&team(), &content).expect("the record should be valid");
    assert!(references.is_empty());
}

#[test]
fn record_values_must_match_their_fields() {
    assert_eq!(
        record_problems(
            &team(),
            json!({
                "role": "",
                "bio": "<p>Hi</p>",
                "years": 2.5,
                "lead": "yes",
                "joined": "1 March",
                "department": "sales",
                "photo": "me.jpg",
                "website": "javascript:alert(1)",
                "links": [{ "label": "A", "href": "/a" }, { "label": "B" }, { "label": "C", "href": "/c" }],
                "office": { "city": "Sydney", "country": "AU" },
                "nickname": "Al",
            })
        ),
        [
            "/fields/nickname",
            "/fields/role",
            "/fields/bio",
            "/fields/years",
            "/fields/lead",
            "/fields/joined",
            "/fields/department",
            "/fields/photo",
            "/fields/website",
            "/fields/links",
            "/fields/links/1/href",
            "/fields/office/country",
        ]
    );
}

#[test]
fn required_fields_must_be_filled() {
    assert_eq!(record_problems(&team(), json!({})), ["/fields/role"]);
}

#[laravel::test]
async fn relations_must_point_at_records_in_the_named_collection(_app: Application) -> laravel::Result<()> {
    let editor = User::factory().create().await?;
    let tags = Collection::factory().create().await?;
    let pages = Collection::factory().create().await?;
    let posts = Collection::factory()
        .schema(json!({ "fields": [
            { "handle": "tags", "label": "Tags", "type": "relation", "collection": tags.handle, "multiple": true },
        ] }))
        .create()
        .await?;

    let rust = content::create_record(&editor, &tags, "Rust".into(), "rust".into()).await?;
    let other = content::create_record(&editor, &pages, "Elsewhere".into(), "elsewhere".into()).await?;
    let post = content::create_record(&editor, &posts, "Hello".into(), "hello".into()).await?;
    assert_eq!(post.kind, DocumentKind::Record);
    assert_eq!(post.collection_id, Some(posts.id));

    let draft = post.draft_revision_id.unwrap();
    let error = content::commit_revision(&post, &editor, draft, record(json!({ "tags": [other.id] })), None)
        .await
        .unwrap_err();
    let invalid = error
        .downcast_ref::<InvalidContent>()
        .expect("the relation should be rejected");
    assert_eq!(invalid.errors[0].path, "/fields/tags/0");

    let saved = content::commit_revision(&post, &editor, draft, record(json!({ "tags": [rust.id] })), None).await?;
    assert_eq!(saved.map(|revision| revision.number), Some(2));
    assert_eq!(
        Revision::find_or_fail(post.draft_revision_id.unwrap()).await?.content,
        Schema::blank_record()
    );

    Ok(())
}

#[laravel::test]
async fn slugs_are_unique_within_a_collection(_app: Application) -> laravel::Result<()> {
    let editor = User::factory().create().await?;
    let posts = Collection::factory().create().await?;
    let events = Collection::factory().create().await?;

    content::create_record(&editor, &posts, "Launch".into(), "launch".into()).await?;
    content::create_record(&editor, &events, "Launch".into(), "launch".into()).await?;
    assert!(
        content::create_record(&editor, &posts, "Again".into(), "launch".into())
            .await
            .is_err()
    );

    Ok(())
}

#[test]
fn dates_use_the_formats_browsers_send() {
    let events = schema(json!([
        { "handle": "day", "label": "Day", "type": "date" },
        { "handle": "starts", "label": "Starts", "type": "date", "time": true },
    ]));

    let content = record(json!({ "day": "2026-12-14", "starts": "2026-12-14T09:30" }));
    assert!(collections::validate(&events, &content).is_ok());
    assert_eq!(
        record_problems(&events, json!({ "day": "2026-12-14T09:30", "starts": "2026-12-14" })),
        ["/fields/day", "/fields/starts"]
    );
}

#[laravel::test]
async fn every_site_starts_with_pages_posts_categories_and_tags(_app: Application) -> laravel::Result<()> {
    let handles: Vec<String> = Collection::query()
        .order_by(Collection::handle)
        .get()
        .await?
        .into_iter()
        .map(|collection| collection.handle)
        .collect();
    assert_eq!(handles, ["categories", "pages", "posts", "tags"]);

    let posts = Collection::first_where(Collection::handle.eq("posts")).await?.unwrap();
    assert_eq!(posts.source, CollectionSource::Core);
    assert!(posts.schema.check(&handles).is_ok());

    Ok(())
}
