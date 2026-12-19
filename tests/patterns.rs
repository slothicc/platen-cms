use std::sync::atomic::{AtomicUsize, Ordering};

use app::actions::content::{self, NewDocument};
use app::blocks::{self, InvalidContent};
use app::models::{Document, DocumentKind, User};
use laravel::testing::prelude::*;
use serde_json::{Value, json};

fn hero() -> Value {
    json!({
        "schema_version": 1,
        "description": "A title over a picture.",
        "category": "hero",
        "parameters": [
            { "handle": "heading", "label": "Heading", "type": "text", "required": true },
            { "handle": "image", "label": "Image", "type": "media" },
        ],
        "defaults": { "heading": "Welcome" },
        "blocks": [{ "id": "root", "type": "section", "props": {}, "children": [
            { "id": "title", "type": "heading", "props": { "level": 1, "text": { "$param": "heading" } } },
            { "id": "pic", "type": "media", "props": { "media_id": { "$param": "image" } } },
        ] }],
    })
}

fn with(mut content: Value, pointer: &str, value: Value) -> Value {
    let (parent, key) = pointer.rsplit_once('/').unwrap();
    match content.pointer_mut(parent).unwrap() {
        Value::Array(items) => items[key.parse::<usize>().unwrap()] = value,
        parent => parent[key] = value,
    }
    content
}

fn problems(content: &Value) -> Vec<String> {
    match blocks::validate_pattern(content) {
        Ok(_) => Vec::new(),
        Err(invalid) => invalid.errors.into_iter().map(|error| error.path).collect(),
    }
}

#[test]
fn a_pattern_has_parameters_and_one_root_block() {
    assert_eq!(problems(&hero()), Vec::<String>::new());
    assert_eq!(
        problems(&json!({ "schema_version": 1, "blocks": [{ "id": "a", "type": "spacer" }] })),
        Vec::<String>::new()
    );
}

#[test]
fn a_pattern_needs_exactly_one_root() {
    assert_eq!(problems(&with(hero(), "/blocks", json!([]))), ["/blocks"]);

    let two = json!([{ "id": "a", "type": "section", "props": {} }, { "id": "b", "type": "section", "props": {} }]);
    assert_eq!(problems(&with(hero(), "/blocks", two)), ["/blocks"]);
}

#[test]
fn a_param_must_name_a_parameter_and_stand_alone() {
    let unknown = with(hero(), "/blocks/0/children/0/props/text", json!({ "$param": "nope" }));
    assert!(problems(&unknown).contains(&"/blocks/0/children/0/props/text".to_owned()));

    let crowded = with(
        hero(),
        "/blocks/0/children/0/props/text",
        json!({ "$param": "heading", "x": 1 }),
    );
    assert!(problems(&crowded).contains(&"/blocks/0/children/0/props/text".to_owned()));
}

#[test]
fn a_parameter_has_to_fit_the_prop_it_fills() {
    // Text can't be a media id...
    let mismatched = with(
        hero(),
        "/blocks/0/children/1/props/media_id",
        json!({ "$param": "heading" }),
    );
    assert_eq!(problems(&mismatched), ["/blocks/0/children/1/props/media_id"]);

    // ...and a default that doesn't fit the field is its own problem.
    assert_eq!(
        problems(&with(hero(), "/defaults/heading", json!(7))),
        ["/defaults/heading"]
    );
}

#[test]
fn only_simple_parameters_are_allowed() {
    for field in [
        json!({ "handle": "people", "label": "People", "type": "relation", "collection": "posts" }),
        json!({ "handle": "items", "label": "Items", "type": "repeater", "fields": [] }),
        json!({ "handle": "images", "label": "Images", "type": "media", "multiple": true }),
        json!({ "handle": "data", "label": "Data", "type": "json" }),
    ] {
        let content = with(hero(), "/parameters/1", field);
        assert!(
            problems(&content).iter().any(|path| path.starts_with("/parameters/1")),
            "{content}"
        );
    }
}

#[test]
fn patterns_dont_nest_and_dont_set_anchors() {
    let nested = with(
        hero(),
        "/blocks/0/children/1",
        json!({ "id": "x", "type": "pattern", "props": { "pattern": "00000000-0000-0000-0000-000000000000" } }),
    );
    assert!(problems(&nested).contains(&"/blocks/0/children/1/type".to_owned()));

    let anchored = with(hero(), "/blocks/0/anchor", json!("hero"));
    assert!(problems(&anchored).contains(&"/blocks/0/anchor".to_owned()));
}

#[test]
fn expanding_fills_params_and_keeps_ids_apart() {
    let root = &hero()["blocks"][0];
    let values = json!({ "heading": "Hi" });
    let expanded = blocks::expand(root, "hero-1", values.as_object().unwrap());

    assert_eq!(expanded["id"], "hero-1");
    assert_eq!(expanded["children"][0]["id"], "hero-1__title");
    assert_eq!(expanded["children"][0]["props"]["text"], "Hi");
    // No value for the image: the prop is left out, so the block's own default applies.
    assert!(expanded["children"][1]["props"].get("media_id").is_none());
}

async fn new_pattern(author: &User, content: Value) -> laravel::Result<Document> {
    static PATTERNS: AtomicUsize = AtomicUsize::new(0);

    content::create_document(
        author,
        NewDocument {
            kind: DocumentKind::Pattern,
            title: "Hero".into(),
            slug: Some(format!("hero-{}", PATTERNS.fetch_add(1, Ordering::Relaxed))),
            content,
        },
    )
    .await
}

async fn save(author: &User, blocks: Value) -> laravel::Result<Result<(), Vec<String>>> {
    static PAGES: AtomicUsize = AtomicUsize::new(0);
    let page = content::create_document(
        author,
        NewDocument {
            kind: DocumentKind::Page,
            title: "About".into(),
            slug: Some(format!("about-{}", PAGES.fetch_add(1, Ordering::Relaxed))),
            content: content::blank_page(),
        },
    )
    .await?;
    let content = json!({ "schema_version": 1, "template": "default", "meta": {}, "blocks": blocks });

    let saved = content::commit_revision(&page, author, page.draft_revision_id.unwrap(), content, None).await;

    Ok(saved.map(|_| ()).map_err(|error| {
        error
            .downcast_ref::<InvalidContent>()
            .expect("the content should be rejected")
            .errors
            .iter()
            .map(|error| error.path.clone())
            .collect()
    }))
}

fn instance(pattern: &Document, values: Value) -> Value {
    json!({ "id": "p1", "type": "pattern", "props": { "pattern": pattern.id.to_string(), "values": values } })
}

#[laravel::test]
async fn an_invalid_pattern_is_never_saved(_app: Application) -> laravel::Result<()> {
    let designer = User::factory().admin().create().await?;

    let error = new_pattern(&designer, with(hero(), "/blocks", json!([])))
        .await
        .unwrap_err();
    assert!(error.downcast_ref::<InvalidContent>().is_some());

    Ok(())
}

#[laravel::test]
async fn pages_use_a_pattern_with_values_that_fit_it(_app: Application) -> laravel::Result<()> {
    let designer = User::factory().admin().create().await?;
    let pattern = new_pattern(&designer, hero()).await?;

    assert_eq!(
        save(&designer, json!([instance(&pattern, json!({ "heading": "About us" }))])).await?,
        Ok(())
    );
    // Two copies of one pattern is fine: each expands under its own id.
    let twice = json!([
        instance(&pattern, json!({ "heading": "One" })),
        { "id": "p2", "type": "pattern", "props": { "pattern": pattern.id.to_string(), "values": { "heading": "Two" } } },
    ]);
    assert_eq!(save(&designer, twice).await?, Ok(()));

    Ok(())
}

#[laravel::test]
async fn a_parameter_left_out_shows_the_patterns_default(_app: Application) -> laravel::Result<()> {
    let designer = User::factory().admin().create().await?;
    let pattern = new_pattern(&designer, hero()).await?;

    // The heading is required, and the pattern gives it a default.
    assert_eq!(save(&designer, json!([instance(&pattern, json!({}))])).await?, Ok(()));

    Ok(())
}

#[laravel::test]
async fn an_instance_has_to_name_a_pattern_and_fill_its_parameters(_app: Application) -> laravel::Result<()> {
    let designer = User::factory().admin().create().await?;
    let pattern = new_pattern(&designer, with(hero(), "/defaults", json!({}))).await?;

    assert_eq!(
        save(
            &designer,
            json!([{ "id": "p1", "type": "pattern", "props": { "pattern": "018f0000-0000-7000-8000-000000000000" } }])
        )
        .await?,
        Err(vec!["/blocks/0/props/pattern".to_owned()])
    );
    assert_eq!(
        save(&designer, json!([instance(&pattern, json!({}))])).await?,
        Err(vec!["/blocks/0/props/values/heading".to_owned()])
    );
    assert_eq!(
        save(
            &designer,
            json!([instance(&pattern, json!({ "heading": "Hi", "nope": 1 }))])
        )
        .await?,
        Err(vec!["/blocks/0/props/values/nope".to_owned()])
    );
    assert_eq!(
        save(&designer, json!([instance(&pattern, json!({ "heading": 3 }))])).await?,
        Err(vec!["/blocks/0/props/values/heading".to_owned()])
    );

    // The value suits the parameter but not the heading it lands in: its text is limited to 300 characters.
    let long = "x".repeat(301);
    assert_eq!(
        save(&designer, json!([instance(&pattern, json!({ "heading": long }))])).await?,
        Err(vec!["/blocks/0/props/values".to_owned()])
    );

    // A page isn't a pattern.
    let page = content::create_document(
        &designer,
        NewDocument {
            kind: DocumentKind::Page,
            title: "Other".into(),
            slug: Some("other".into()),
            content: content::blank_page(),
        },
    )
    .await?;
    assert_eq!(
        save(&designer, json!([instance(&page, json!({}))])).await?,
        Err(vec!["/blocks/0/props/pattern".to_owned()])
    );

    Ok(())
}

#[test]
fn which_pattern_an_instance_shows_is_layout_and_its_values_are_content() {
    let page = |pattern: &str, heading: &str| {
        json!({ "template": "default", "blocks": [
            { "id": "p1", "type": "pattern", "props": { "pattern": pattern, "values": { "heading": heading } } },
        ] })
    };

    assert_eq!(blocks::layout(&page("a", "One")), blocks::layout(&page("a", "Two")));
    assert_ne!(blocks::layout(&page("a", "One")), blocks::layout(&page("b", "One")));
}

#[laravel::test]
async fn a_pattern_may_bind_to_the_fields_of_the_page_it_is_used_on(_app: Application) -> laravel::Result<()> {
    let designer = User::factory().admin().create().await?;
    let bound = |field: &str| with(hero(), "/blocks/0/children/0/props/text", json!({ "$bind": field }));

    assert!(new_pattern(&designer, bound("record.title")).await.is_ok());

    let error = new_pattern(&designer, bound("record.nickname")).await.unwrap_err();
    let invalid = error
        .downcast_ref::<InvalidContent>()
        .expect("the content should be rejected");
    assert_eq!(invalid.errors[0].path, "/blocks/0/children/0/props/text");

    Ok(())
}
