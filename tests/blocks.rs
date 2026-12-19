use app::actions::content::{self, NewDocument};
use app::blocks::{self, ContentError, InvalidContent};
use app::models::{DocumentKind, Revision, User};
use laravel::testing::prelude::*;
use serde_json::{Value, json};

fn page(blocks: Value) -> Value {
    json!({ "schema_version": 1, "template": "default", "meta": {}, "blocks": blocks })
}

fn errors(content: Value) -> Vec<ContentError> {
    blocks::validate(&content)
        .expect_err("the content should be invalid")
        .errors
}

fn paths(content: Value) -> Vec<String> {
    errors(content).into_iter().map(|error| error.path).collect()
}

#[test]
fn a_composed_page_is_valid() {
    let content = page(json!([
        { "id": "hero", "type": "section", "props": { "scheme": "dark", "background": "aurora" }, "children": [
            { "id": "c1", "type": "container", "props": { "width": "wide" }, "children": [
                { "id": "g1", "type": "grid", "props": { "columns": 12 }, "children": [
                    { "id": "h1", "type": "heading", "props": { "level": 1, "text": "Meet the team" },
                      "style": { "md": { "gridColumn": "1 / span 7", "fontSize": "token:type.display" } } },
                    { "id": "m1", "type": "media", "props": { "media_id": 42, "alt": "The team", "focal": { "x": 0.5, "y": 0.3 } },
                      "style": { "md": { "gridColumn": "6 / span 7", "marginTop": "-6rem", "zIndex": -1 } },
                      "effects": ["parallax-slow"] },
                ] },
                { "id": "t1", "type": "text", "props": { "content": { "type": "doc", "content": [
                    { "type": "paragraph", "content": [
                        { "type": "text", "text": "We build " },
                        { "type": "text", "text": "calm", "marks": [{ "type": "bold" }] },
                        { "type": "text", "text": " sites.", "marks": [{ "type": "link", "attrs": { "href": "/about" } }] },
                    ] },
                    { "type": "bulletList", "content": [
                        { "type": "listItem", "content": [{ "type": "paragraph", "content": [{ "type": "text", "text": "Fast" }] }] },
                    ] },
                ] } } },
                { "id": "b1", "type": "button", "variant": "secondary", "props": { "label": "Contact", "href": "mailto:hi@example.com" },
                  "style": { "hover": { "transform": "translateY(-4px)", "boxShadow": "token:shadow.float" } } },
            ] },
        ] },
        { "id": "s2", "type": "spacer" },
    ]));

    assert_eq!(
        blocks::validate(&content).map(|_| ()).map_err(|error| error.errors),
        Ok(())
    );
    assert!(blocks::validate(&content::blank_page()).is_ok());
}

#[test]
fn the_envelope_is_checked() {
    assert_eq!(
        paths(json!({ "schema_version": 2, "template": "Not A Name", "blocks": {}, "extra": true })),
        ["/extra", "/schema_version", "/template", "/meta", "/blocks"]
    );
}

#[test]
fn blocks_need_a_known_type_and_a_unique_id() {
    let problems = errors(page(json!([
        { "id": "a", "type": "carousel" },
        { "id": "a", "type": "spacer" },
        { "id": "has space", "type": "divider" },
        { "type": "divider", "colour": "red" },
    ])));

    let paths: Vec<_> = problems.iter().map(|error| error.path.as_str()).collect();
    assert_eq!(
        paths,
        [
            "/blocks/0/type",
            "/blocks/1/id",
            "/blocks/2/id",
            "/blocks/3/colour",
            "/blocks/3/id"
        ]
    );
    assert!(problems[0].message.contains("Known types:"));
}

#[test]
fn props_are_checked_against_the_block_schema() {
    assert_eq!(
        paths(page(json!([
            { "id": "h", "type": "heading", "props": { "level": 7, "text": "Hi" } },
            { "id": "b", "type": "button", "props": { "label": "Go", "href": "javascript:alert(1)" } },
            { "id": "m", "type": "media", "props": { "media_id": 1, "focus": {} } },
        ]))),
        ["/blocks/0/props/level", "/blocks/1/props/href", "/blocks/2/props"]
    );
}

#[test]
fn only_containers_take_children() {
    assert_eq!(
        paths(page(json!([
            { "id": "h", "type": "heading", "props": { "text": "Hi" }, "children": [{ "id": "x", "type": "spacer" }] },
            { "id": "d", "type": "divider", "children": [] },
            { "id": "s", "type": "spacer", "effects": ["reveal-up"], "binding": { "source": "collection:team" } },
        ]))),
        ["/blocks/0/children", "/blocks/2/binding", "/blocks/2/effects"]
    );
}

#[test]
fn variants_must_exist() {
    assert_eq!(
        paths(page(json!([
            { "id": "b", "type": "button", "variant": "huge", "props": { "label": "Go", "href": "/" } },
            { "id": "h", "type": "heading", "variant": "primary", "props": { "text": "Hi" } },
            { "id": "s", "type": "spacer", "variant": "default" },
        ]))),
        ["/blocks/0/variant", "/blocks/1/variant", "/blocks/2/variant"]
    );
}

#[test]
fn built_in_blocks_offer_variants_that_content_may_use() {
    let used = json!([
        { "id": "a", "type": "heading", "variant": "display", "props": { "text": "Hi" } },
        { "id": "b", "type": "text", "variant": "lead", "props": { "content": { "type": "doc", "content": [] } } },
        { "id": "c", "type": "stack", "variant": "card", "props": {} },
        { "id": "d", "type": "section", "variant": "subtle", "props": {} },
        { "id": "e", "type": "divider", "variant": "accent", "props": {} },
        { "id": "f", "type": "button", "variant": "ghost", "props": { "label": "Go", "href": "/" } },
    ]);

    assert!(blocks::validate(&page(used)).is_ok());
}

#[test]
fn anchors_are_link_friendly_and_unique() {
    assert_eq!(
        paths(page(json!([
            { "id": "a", "type": "divider", "anchor": "pricing" },
            { "id": "b", "type": "divider", "anchor": "pricing" },
            { "id": "c", "type": "divider", "anchor": "Our Team" },
            { "id": "d", "type": "divider", "anchor": "2024" },
            { "id": "e", "type": "divider", "anchor": 7 },
            { "id": "f", "type": "section", "anchor": "team-2024", "children": [] },
        ]))),
        [
            "/blocks/1/anchor",
            "/blocks/2/anchor",
            "/blocks/3/anchor",
            "/blocks/4/anchor"
        ]
    );
}

#[test]
fn style_objects_use_known_keys_properties_and_tokens() {
    let style = |style: Value| page(json!([{ "id": "s", "type": "spacer", "style": style }]));

    let mut found = paths(style(json!({
        "tablet": {},
        "base": { "content": "'x'", "zIndex": 2, "width": 10, "color": "token:colour.primary", "gap": "token:spacing" },
        "md": "wide",
    })));
    found.sort();

    assert_eq!(
        found,
        [
            "/blocks/0/style/base/color",
            "/blocks/0/style/base/content",
            "/blocks/0/style/base/gap",
            "/blocks/0/style/base/width",
            "/blocks/0/style/md",
            "/blocks/0/style/tablet",
        ]
    );
}

#[test]
fn raw_values_cannot_escape_their_declaration() {
    for value in [
        "red; background: blue",
        "red}body{display:none",
        "url(https://evil.example/x.png)",
        "URL( x )",
        "image-set('x.png' 1x)",
        "calc(1px + (2px)",
        "'unterminated",
        "1px)",
        "red !important",
        "@import 'x'",
        "/* comment */ red",
        "red\\3b",
        "</style><script>",
        "",
    ] {
        let content = page(json!([{ "id": "s", "type": "spacer", "style": { "base": { "color": value } } }]));
        assert!(blocks::validate(&content).is_err(), "`{value}` should be rejected");
    }

    for value in [
        "calc(token:spacing.md * 2)",
        "1px solid token:color.border",
        "linear-gradient(120deg, token:color.primary, #ec4899)",
        "clamp(1rem, 2vw + 1rem, 3rem)",
        "\"Fraunces\", serif",
        "polygon(0 0, 100% 0, 100% 85%, 0 100%)",
        "[full-start] minmax(1rem, 1fr) [content-start] 60ch [content-end]",
    ] {
        let content = page(json!([{ "id": "s", "type": "spacer", "style": { "base": { "background": value } } }]));
        assert_eq!(
            blocks::validate(&content).map(|_| ()).map_err(|error| error.errors),
            Ok(()),
            "`{value}` should be allowed"
        );
    }
}

#[test]
fn deeply_nested_blocks_are_rejected() {
    let mut tree = json!({ "id": "leaf", "type": "spacer" });
    for depth in 0..30 {
        tree = json!({ "id": format!("s{depth}"), "type": "stack", "children": [tree] });
    }

    assert!(
        paths(page(json!([tree])))
            .iter()
            .any(|path| path.ends_with("/children"))
    );
}

#[laravel::test]
async fn invalid_content_is_never_saved(_app: Application) -> laravel::Result<()> {
    let editor = User::factory().create().await?;
    let invalid = page(json!([{ "id": "h", "type": "heading", "props": { "level": 9, "text": "Hi" } }]));

    let created = content::create_document(
        &editor,
        NewDocument {
            kind: DocumentKind::Page,
            title: "About".into(),
            slug: Some("about".into()),
            content: invalid.clone(),
        },
    )
    .await;
    assert!(created.unwrap_err().is::<InvalidContent>());

    let page_document = content::create_document(
        &editor,
        NewDocument {
            kind: DocumentKind::Page,
            title: "About".into(),
            slug: Some("about".into()),
            content: content::blank_page(),
        },
    )
    .await?;
    let committed = content::commit_revision(
        &page_document,
        &editor,
        page_document.draft_revision_id.unwrap(),
        invalid,
        None,
    )
    .await;

    assert!(committed.unwrap_err().is::<InvalidContent>());
    assert_eq!(Revision::query().count().await?, 1);

    Ok(())
}

#[test]
fn the_template_and_meta_must_match_the_manifest() {
    let mut content = page(json!([]));
    content["template"] = json!("brochure");
    content["meta"] = json!({ "title": "x".repeat(200), "noindex": "yes", "keywords": "cms" });

    let mut found = paths(content);
    found.sort();

    assert_eq!(found, ["/meta", "/meta/noindex", "/meta/title", "/template"]);

    let mut valid = page(json!([]));
    valid["template"] = json!("landing");
    valid["meta"] = json!({ "title": "About us", "description": "Who we are.", "noindex": true });
    assert!(blocks::validate(&valid).is_ok());
}

fn with_theme(page_theme: Value, section_theme: Value) -> Value {
    let mut content = page(json!([{ "id": "band", "type": "section", "theme": section_theme }]));
    content["theme"] = page_theme;
    content
}

#[test]
fn pages_and_sections_may_override_theme_tokens() {
    let overrides = json!({
        "schemes": { "light": { "primary": "#0f766e" }, "dark": { "primary": "oklch(70% 0.15 180)" } },
        "fonts": { "heading": { "stack": "Georgia, serif" } },
        "type": { "ratio": [1.25, 1.4], "steps": { "h1": 6 } },
        "spacing": { "section": "3rem" },
        "gradient": { "campaign": "linear-gradient(120deg, var(--color-primary), #f97316)" },
    });

    assert_eq!(
        blocks::validate(&with_theme(overrides.clone(), overrides))
            .map(|_| ())
            .map_err(|e| e.errors),
        Ok(())
    );
}

#[test]
fn theme_overrides_are_checked_where_they_are_set() {
    let bad = json!({
        "breakpoints": { "md": "50rem" },
        "schemes": { "light": { "primary": "red; }" } },
        "fonts": { "heading": { "stack": "serif", "source": 4 } },
        "type": { "ratio": [0.5, 1.2] },
        "radius": { "Big": "1rem" },
        "shadow": "none",
    });

    let mut found = paths(with_theme(bad.clone(), json!({})));
    found.sort();
    assert_eq!(
        found,
        [
            "/theme/breakpoints",
            "/theme/fonts/heading",
            "/theme/radius/Big",
            "/theme/schemes/light/primary",
            "/theme/shadow",
            "/theme/type/ratio",
        ]
    );

    assert!(
        paths(with_theme(json!({}), bad))
            .iter()
            .all(|path| path.starts_with("/blocks/0/theme/"))
    );
}

#[test]
fn only_sections_take_theme_overrides() {
    let content = page(
        json!([{ "id": "h", "type": "heading", "props": { "text": "Hi" }, "theme": { "spacing": { "md": "2rem" } } }]),
    );

    assert_eq!(paths(content), ["/blocks/0/theme"]);
}

#[test]
fn overriding_the_theme_is_part_of_the_layout() {
    let plain = page(json!([{ "id": "band", "type": "section" }]));

    assert_ne!(
        blocks::layout(&plain),
        blocks::layout(&with_theme(json!({ "spacing": { "md": "2rem" } }), json!({})))
    );
    assert_ne!(
        blocks::layout(&plain),
        blocks::layout(&page(
            json!([{ "id": "band", "type": "section", "theme": { "spacing": { "md": "2rem" } } }])
        ))
    );
}
