use app::actions::content::{self, NewDocument};
use app::models::{Document, DocumentKind, Revision, Role, User};
use laravel::testing::prelude::*;
use serde_json::{Value, json};

fn hero() -> Value {
    json!({
        "schema_version": 1,
        "category": "hero",
        "parameters": [{ "handle": "heading", "label": "Heading", "type": "text" }],
        "defaults": { "heading": "Welcome" },
        "blocks": [{ "id": "root", "type": "section", "props": {}, "children": [
            { "id": "title", "type": "heading", "props": { "level": 1, "text": { "$param": "heading" } } },
        ] }],
    })
}

async fn designer() -> laravel::Result<User> {
    User::factory().role(Role::Editor).create().await
}

async fn pattern(user: &User, slug: &str) -> laravel::Result<Document> {
    content::create_document(
        user,
        NewDocument {
            kind: DocumentKind::Pattern,
            title: "Hero".into(),
            slug: Some(slug.into()),
            content: hero(),
        },
    )
    .await
}

async fn page_using(user: &User, pattern: &Document) -> laravel::Result<Document> {
    let page = content::create_document(
        user,
        NewDocument {
            kind: DocumentKind::Page,
            title: "About".into(),
            slug: Some("about".into()),
            content: content::blank_page(),
        },
    )
    .await?;
    let blocks =
        json!([{ "id": "p1", "type": "pattern", "props": { "pattern": pattern.id.to_string(), "values": {} } }]);
    let content = json!({ "schema_version": 1, "template": "default", "meta": {}, "blocks": blocks });
    content::commit_revision(&page, user, page.draft_revision_id.unwrap(), content, None).await?;

    Ok(page)
}

#[laravel::test]
async fn designers_create_patterns_and_authors_cannot(app: Application) -> laravel::Result<()> {
    let author = User::factory().role(Role::Author).create().await?;
    let editor = designer().await?;

    app.get("/admin/patterns").acting_as(&author).await.assert_forbidden();
    app.post("/admin/patterns")
        .acting_as(&author)
        .json(json!({ "title": "Hero", "slug": "hero" }))
        .await
        .assert_forbidden();

    app.post("/admin/patterns")
        .acting_as(&editor)
        .json(json!({ "title": "Hero", "slug": "hero" }))
        .await
        .assert_redirect();

    let created = Document::query()
        .filter(Document::kind.eq(DocumentKind::Pattern))
        .first()
        .await?
        .expect("the pattern should exist");
    assert_eq!(created.slug.as_deref(), Some("hero"));

    // A new pattern starts as one empty section, ready for blocks and parameters.
    let draft = Revision::find_or_fail(created.draft_revision_id.unwrap()).await?;
    assert_eq!(draft.content["blocks"][0]["type"], "section");
    assert_eq!(draft.content["parameters"], json!([]));

    Ok(())
}

#[laravel::test]
async fn a_patterns_handle_is_its_own(app: Application) -> laravel::Result<()> {
    let editor = designer().await?;
    let existing = pattern(&editor, "hero").await?;

    app.post("/admin/patterns")
        .acting_as(&editor)
        .json(json!({ "title": "Another", "slug": "hero" }))
        .await
        .assert_invalid(&["slug"]);

    // Keeping its own handle while it is renamed is fine.
    app.put(format!("/admin/patterns/{}", existing.id))
        .acting_as(&editor)
        .json(json!({ "title": "Big hero", "slug": "hero" }))
        .await
        .assert_redirect();
    assert_eq!(Document::find_or_fail(existing.id).await?.title, "Big hero");

    Ok(())
}

#[laravel::test]
async fn patterns_are_listed_with_the_pages_that_use_them(app: Application) -> laravel::Result<()> {
    let editor = designer().await?;
    let used = pattern(&editor, "hero").await?;
    pattern(&editor, "banner").await?;
    page_using(&editor, &used).await?;

    app.get("/admin/patterns")
        .acting_as(&editor)
        .await
        .assert_ok()
        .assert_inertia()
        .component("patterns/Index")
        .satisfies("patterns", |patterns: Vec<Value>| {
            let uses = |slug: &str| {
                patterns
                    .iter()
                    .find(|pattern| pattern["slug"] == slug)
                    .map(|p| p["usedOn"].clone())
            };

            patterns.len() == 2 && uses("hero") == Some(json!(1)) && uses("banner") == Some(json!(0))
        });

    Ok(())
}

#[laravel::test]
async fn the_pattern_editor_is_the_page_editor_with_the_patterns_content(app: Application) -> laravel::Result<()> {
    let editor = designer().await?;
    let hero = pattern(&editor, "hero").await?;
    page_using(&editor, &hero).await?;

    app.get(format!("/admin/patterns/{}/edit", hero.id))
        .acting_as(&editor)
        .await
        .assert_ok()
        .assert_inertia()
        .component("pages/Edit")
        .equals("kind", "pattern")
        .equals("draft.content", self::hero())
        .equals("lock.mine", true)
        .equals("usedOn.0.title", "About");

    // Pages edit with the patterns they can show.
    let page = Document::query()
        .filter(Document::kind.eq(DocumentKind::Page))
        .first()
        .await?
        .unwrap();
    app.get(format!("/admin/pages/{}/edit", page.id))
        .acting_as(&editor)
        .await
        .assert_inertia()
        .equals("patterns.0.id", hero.id.to_string())
        .equals("patterns.0.content", self::hero());

    Ok(())
}

#[laravel::test]
async fn a_pattern_autosaves_and_saves_as_versions(app: Application) -> laravel::Result<()> {
    let editor = designer().await?;
    let hero = pattern(&editor, "hero").await?;
    let base = hero.draft_revision_id.unwrap();
    let edited = {
        let mut content = self::hero();
        content["defaults"]["heading"] = json!("Hello");
        content
    };

    app.put(format!("/admin/patterns/{}/working-copy", hero.id))
        .acting_as(&editor)
        .json(json!({ "base_revision_id": base, "content": edited }))
        .await
        .assert_ok();

    app.post(format!("/admin/patterns/{}/revisions", hero.id))
        .acting_as(&editor)
        .json(json!({ "base_revision_id": base, "content": edited }))
        .await
        .assert_redirect_to(format!("/admin/patterns/{}/edit", hero.id));

    let saved = Revision::find_or_fail(Document::find_or_fail(hero.id).await?.draft_revision_id.unwrap()).await?;
    assert_eq!((saved.number, saved.content), (2, edited));

    Ok(())
}

#[laravel::test]
async fn a_pattern_that_does_not_hold_together_is_not_saved(app: Application) -> laravel::Result<()> {
    let editor = designer().await?;
    let hero = pattern(&editor, "hero").await?;
    let broken = {
        let mut content = self::hero();
        content["blocks"][0]["children"][0]["props"]["text"] = json!({ "$param": "missing" });
        content
    };

    app.post(format!("/admin/patterns/{}/revisions", hero.id))
        .acting_as(&editor)
        .json(json!({ "base_revision_id": hero.draft_revision_id, "content": broken }))
        .await
        .assert_invalid(&["content.blocks.0.children.0.props.text"]);

    Ok(())
}

#[laravel::test]
async fn authors_cannot_edit_patterns(app: Application) -> laravel::Result<()> {
    let editor = designer().await?;
    let author = User::factory().role(Role::Author).create().await?;
    let hero = pattern(&editor, "hero").await?;
    let base = hero.draft_revision_id.unwrap();

    app.get(format!("/admin/patterns/{}/edit", hero.id))
        .acting_as(&author)
        .await
        .assert_forbidden();
    app.put(format!("/admin/patterns/{}/working-copy", hero.id))
        .acting_as(&author)
        .json(json!({ "base_revision_id": base, "content": self::hero() }))
        .await
        .assert_forbidden();
    app.post(format!("/admin/patterns/{}/revisions", hero.id))
        .acting_as(&author)
        .json(json!({ "base_revision_id": base, "content": self::hero() }))
        .await
        .assert_forbidden();
    app.delete(format!("/admin/patterns/{}", hero.id))
        .acting_as(&author)
        .await
        .assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn a_pattern_in_use_stays_until_nothing_uses_it(app: Application) -> laravel::Result<()> {
    let editor = designer().await?;
    let used = pattern(&editor, "hero").await?;
    let spare = pattern(&editor, "banner").await?;
    page_using(&editor, &used).await?;

    app.delete(format!("/admin/patterns/{}", used.id))
        .acting_as(&editor)
        .await
        .assert_status(409);
    assert!(Document::find(used.id).await?.is_some());

    app.delete(format!("/admin/patterns/{}", spare.id))
        .acting_as(&editor)
        .await
        .assert_redirect_to("/admin/patterns");
    assert!(Document::find(spare.id).await?.is_none());

    Ok(())
}
