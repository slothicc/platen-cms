use std::sync::atomic::{AtomicUsize, Ordering};

use app::actions::content::{self, NewDocument};
use app::blocks::{self, InvalidContent};
use app::collections::Schema;
use app::models::{Collection, Document, DocumentKind, Role, User};
use laravel::model::update;
use laravel::testing::prelude::*;
use serde_json::{Value, json};

fn page(fields: Value, blocks: Value) -> Value {
    json!({ "schema_version": 1, "template": "default", "meta": {}, "fields": fields, "blocks": blocks })
}

fn page_fields(fields: Value) -> Value {
    page(fields, json!([]))
}

fn heading(bind: &str) -> Value {
    json!({ "id": "h", "type": "heading", "props": { "text": { "$bind": bind } } })
}

async fn give_pages(fields: Value) -> laravel::Result<()> {
    let mut pages = Collection::pages().await?;
    let schema = Schema::parse(json!({ "fields": fields })).expect("the schema should be readable");
    update!(pages { schema: schema }).await?;

    Ok(())
}

async fn new_page(author: &User, slug: &str) -> laravel::Result<Document> {
    let new = NewDocument {
        kind: DocumentKind::Page,
        title: "About".into(),
        slug: Some(slug.into()),
        content: content::blank_page(),
    };

    content::create_document(author, new).await
}

/// Saves `content` as a new version of a fresh page, answering the paths of any problems.
async fn save(author: &User, content: Value) -> laravel::Result<Result<(), Vec<String>>> {
    static PAGES: AtomicUsize = AtomicUsize::new(0);
    let page = new_page(author, &format!("page-{}", PAGES.fetch_add(1, Ordering::Relaxed))).await?;

    let saved = content::commit_revision(&page, author, page.draft_revision_id.unwrap(), content, None).await;

    Ok(saved.map(|_| ()).map_err(|error| problems(&error)))
}

fn problems(error: &laravel::Error) -> Vec<String> {
    error
        .downcast_ref::<InvalidContent>()
        .expect("the content should be rejected")
        .errors
        .iter()
        .map(|error| error.path.clone())
        .collect()
}

#[test]
fn bound_props_stand_in_for_required_values() {
    let bindings = blocks::validate(&page(json!({}), json!([heading("record.contact.email")])))
        .expect("the content should be valid");

    assert_eq!(bindings[0].path, "/blocks/0/props/text");
    assert_eq!(bindings[0].field, ["contact", "email"]);
}

#[test]
fn bindings_must_be_well_formed() {
    let content = page(
        json!([]),
        json!([
            { "id": "a", "type": "heading", "props": { "text": { "$bind": "title" } } },
            { "id": "b", "type": "stack", "binding": { "source": "collection:team" } },
        ]),
    );
    let invalid = blocks::validate(&content).expect_err("the content should be invalid");
    let paths: Vec<_> = invalid.errors.into_iter().map(|error| error.path).collect();

    assert_eq!(paths, ["/fields", "/blocks/0/props/text", "/blocks/1/binding"]);
}

#[test]
fn binding_a_prop_is_a_layout_change() {
    let bound = page(json!({}), json!([heading("record.title")]));
    let typed = page(json!({}), json!([{ "id": "h", "type": "heading", "props": { "text": "About us" } }]));

    assert_ne!(blocks::layout(&bound), blocks::layout(&typed));
    assert_eq!(
        blocks::layout(&bound),
        blocks::layout(&page(json!({ "tagline": "Since 1952" }), json!([heading("record.title")])))
    );
}

#[laravel::test]
async fn pages_keep_values_for_the_fields_the_pages_collection_gives_them(_app: Application) -> laravel::Result<()> {
    let editor = User::factory().role(Role::Editor).create().await?;
    give_pages(json!([
        { "handle": "tagline", "label": "Tagline", "type": "text", "required": true },
        { "handle": "featured", "label": "Featured", "type": "boolean" },
    ]))
    .await?;

    // A page starts before its details are known...
    let page = new_page(&editor, "draft").await?;
    assert_eq!(page.kind, DocumentKind::Page);

    assert_eq!(
        save(&editor, page_fields(json!({ "featured": "yes", "colour": "red" }))).await?,
        Err(vec![
            "/fields/colour".to_owned(),
            "/fields/tagline".to_owned(),
            "/fields/featured".to_owned(),
        ])
    );
    assert_eq!(
        save(&editor, page_fields(json!({ "tagline": "Since 1952", "featured": true }))).await?,
        Ok(())
    );

    Ok(())
}

#[laravel::test]
async fn props_bind_to_fields_pages_have(_app: Application) -> laravel::Result<()> {
    let designer = User::factory().admin().create().await?;
    give_pages(json!([
        { "handle": "tagline", "label": "Tagline", "type": "text" },
        { "handle": "contact", "label": "Contact", "type": "group", "fields": [
            { "handle": "email", "label": "Email", "type": "text" },
        ] },
        { "handle": "links", "label": "Links", "type": "repeater", "fields": [
            { "handle": "href", "label": "Address", "type": "link" },
        ] },
    ]))
    .await?;

    assert_eq!(
        save(
            &designer,
            page(
                json!({}),
                json!([
                    { "id": "a", "type": "heading", "props": { "text": { "$bind": "record.nickname" } } },
                    { "id": "b", "type": "heading", "props": { "text": { "$bind": "record.links" } } },
                    { "id": "c", "type": "heading", "props": { "text": { "$bind": "record.tagline.name" } } },
                ]),
            ),
        )
        .await?,
        Err(vec![
            "/blocks/0/props/text".to_owned(),
            "/blocks/1/props/text".to_owned(),
            "/blocks/2/props/text".to_owned(),
        ])
    );
    assert_eq!(
        save(
            &designer,
            page(
                json!({ "tagline": "Since 1952" }),
                json!([
                    { "id": "a", "type": "heading", "props": { "text": { "$bind": "record.tagline" } } },
                    { "id": "b", "type": "heading", "props": { "text": { "$bind": "record.contact.email" } } },
                    { "id": "c", "type": "heading", "props": { "text": { "$bind": "record.title" } } },
                ]),
            ),
        )
        .await?,
        Ok(())
    );

    Ok(())
}

#[laravel::test]
async fn only_pages_have_fields_to_bind_to(_app: Application) -> laravel::Result<()> {
    let designer = User::factory().admin().create().await?;
    let new = NewDocument {
        kind: DocumentKind::Pattern,
        title: "Banner".into(),
        slug: Some("banner".into()),
        content: page(json!({}), json!([heading("record.title")])),
    };

    let error = content::create_document(&designer, new).await.unwrap_err();
    assert_eq!(problems(&error), ["/blocks/0/props/text", "/fields"]);

    Ok(())
}

#[laravel::test]
async fn the_pages_collection_holds_the_fields_and_not_the_pages(app: Application) -> laravel::Result<()> {
    let admin = User::factory().admin().create().await?;
    new_page(&admin, "about").await?;

    app.get("/admin/collections")
        .acting_as(&admin)
        .await
        .assert_inertia()
        .satisfies("collections", |collections: Vec<Value>| {
            collections
                .iter()
                .any(|collection| collection["handle"] == "pages" && collection["records"] == 1)
        });

    app.put("/admin/collections/pages")
        .acting_as(&admin)
        .json(json!({
            "name": "Pages",
            "singular_name": "Page",
            "icon": "file-text",
            "route_pattern": "/pages/{slug}",
            "schema": { "fields": [{ "handle": "tagline", "label": "Tagline", "type": "text" }] },
        }))
        .await
        .assert_redirect_to("/admin/collections/pages/edit");

    let pages = Collection::pages().await?;
    assert_eq!(pages.schema.fields[0].handle, "tagline");
    assert_eq!(pages.route_pattern, None);

    // Pages are edited in the page editor, and records can't point at them...
    app.get("/admin/collections/pages/records")
        .acting_as(&admin)
        .await
        .assert_not_found();
    app.post("/admin/collections/pages/records")
        .acting_as(&admin)
        .json(json!({ "title": "About", "slug": "about-us" }))
        .await
        .assert_not_found();
    app.get("/admin/collections/posts/edit")
        .acting_as(&admin)
        .await
        .assert_inertia()
        .satisfies("collections", |targets: Vec<Value>| {
            !targets.iter().any(|target| target["handle"] == "pages")
        });

    Ok(())
}

#[laravel::test]
async fn the_editor_gets_the_fields_pages_have(app: Application) -> laravel::Result<()> {
    let editor = User::factory().role(Role::Editor).create().await?;
    give_pages(json!([{ "handle": "tagline", "label": "Tagline", "type": "text" }])).await?;
    let page = new_page(&editor, "about").await?;

    app.get(format!("/admin/pages/{}/edit", page.id))
        .acting_as(&editor)
        .await
        .assert_inertia()
        .equals("fields.0.handle", "tagline");

    Ok(())
}
