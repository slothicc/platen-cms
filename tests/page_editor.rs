use app::actions::content::{self, NewDocument};
use app::models::{Document, DocumentKind, Revision, Role, User, WorkingCopy};
use laravel::testing::prelude::*;
use serde_json::{Value, json};

async fn new_page(author: &User, slug: &str) -> laravel::Result<Document> {
    content::create_document(
        author,
        NewDocument {
            kind: DocumentKind::Page,
            title: "About".into(),
            slug: Some(slug.into()),
            content: page_with_heading("About us"),
        },
    )
    .await
}

fn page_with_heading(text: &str) -> Value {
    let mut page = content::blank_page();
    page["blocks"] = json!([{ "id": "h", "type": "heading", "props": { "level": 1, "text": text } }]);
    page
}

/// Spaces around formatted words matter in rich text, so they must survive the round trip.
fn rich_text() -> Value {
    let mut page = content::blank_page();
    page["blocks"] = json!([{ "id": "t", "type": "text", "props": { "content": { "type": "doc", "content": [
        { "type": "paragraph", "content": [
            { "type": "text", "text": "We build " },
            { "type": "text", "text": "calm", "marks": [{ "type": "bold" }] },
            { "type": "text", "text": " sites. " },
        ] },
    ] } } }]);
    page
}

#[laravel::test]
async fn the_editor_opens_on_the_draft(app: Application) -> laravel::Result<()> {
    let editor = User::factory().role(Role::Editor).create().await?;
    let author = User::factory().role(Role::Author).create().await?;
    let viewer = User::factory().role(Role::Viewer).create().await?;
    let page = new_page(&editor, "about").await?;

    app.get(format!("/admin/pages/{}/edit", page.id))
        .acting_as(&editor)
        .await
        .assert_ok()
        .assert_inertia()
        .component("pages/Edit")
        .equals("draft.id", page.draft_revision_id.unwrap())
        .equals("draft.content", page_with_heading("About us"))
        .equals("workingCopy", Value::Null)
        .equals("siteTheme.tokens", app::theme::default_content())
        .equals("can.design", true);

    app.get(format!("/admin/pages/{}/edit", page.id))
        .acting_as(&author)
        .await
        .assert_inertia()
        .equals("can.design", false);

    app.get(format!("/admin/pages/{}/edit", page.id))
        .acting_as(&viewer)
        .await
        .assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn the_editor_offers_every_page_to_link_to(app: Application) -> laravel::Result<()> {
    let editor = User::factory().role(Role::Editor).create().await?;
    let about = new_page(&editor, "about").await?;
    let contact = content::create_document(
        &editor,
        NewDocument {
            kind: DocumentKind::Page,
            title: "Contact".into(),
            slug: Some("contact".into()),
            content: content::blank_page(),
        },
    )
    .await?;

    app.get(format!("/admin/pages/{}/edit", contact.id))
        .acting_as(&editor)
        .await
        .assert_inertia()
        .equals(
            "pages",
            json!([
                { "id": about.id, "title": "About", "slug": "about" },
                { "id": contact.id, "title": "Contact", "slug": "contact" },
            ]),
        );

    Ok(())
}

#[laravel::test]
async fn autosaving_keeps_content_exactly_as_sent(app: Application) -> laravel::Result<()> {
    let editor = User::factory().role(Role::Editor).create().await?;
    let page = new_page(&editor, "about").await?;

    app.put(format!("/admin/pages/{}/working-copy", page.id))
        .acting_as(&editor)
        .json(json!({ "base_revision_id": page.draft_revision_id, "content": rich_text() }))
        .await
        .assert_ok()
        .assert_json_path_where("savedAt", |saved_at: String| !saved_at.is_empty());

    let copy = WorkingCopy::find_or_fail(page.id).await?;
    assert_eq!(copy.content, rich_text());

    app.get(format!("/admin/pages/{}/edit", page.id))
        .acting_as(&editor)
        .await
        .assert_inertia()
        .equals("workingCopy.content", rich_text())
        .equals("workingCopy.mine", true);

    Ok(())
}

#[laravel::test]
async fn autosaving_onto_an_old_version_is_a_conflict(app: Application) -> laravel::Result<()> {
    let editor = User::factory().role(Role::Editor).create().await?;
    let page = new_page(&editor, "about").await?;
    let first = page.draft_revision_id.unwrap();
    content::commit_revision(&page, &editor, first, page_with_heading("Newer"), None).await?;

    app.put(format!("/admin/pages/{}/working-copy", page.id))
        .acting_as(&editor)
        .json(json!({ "base_revision_id": first, "content": rich_text() }))
        .await
        .assert_status(409);

    Ok(())
}

#[laravel::test]
async fn saving_a_version_commits_the_content(app: Application) -> laravel::Result<()> {
    let editor = User::factory().role(Role::Editor).create().await?;
    let page = new_page(&editor, "about").await?;

    app.post(format!("/admin/pages/{}/revisions", page.id))
        .acting_as(&editor)
        .json(json!({
            "base_revision_id": page.draft_revision_id,
            "content": rich_text(),
            "message": "  Rewrite the intro  ",
        }))
        .await
        .assert_redirect_to(format!("/admin/pages/{}/edit", page.id));

    let page = Document::find_or_fail(page.id).await?;
    let revision = Revision::find_or_fail(page.draft_revision_id.unwrap()).await?;
    assert_eq!(revision.number, 2);
    assert_eq!(revision.content, rich_text());
    assert_eq!(revision.message.as_deref(), Some("Rewrite the intro"));

    Ok(())
}

#[laravel::test]
async fn invalid_content_comes_back_as_errors_on_its_path(app: Application) -> laravel::Result<()> {
    let editor = User::factory().role(Role::Editor).create().await?;
    let page = new_page(&editor, "about").await?;
    let mut invalid = page_with_heading("Hi");
    invalid["blocks"][0]["props"]["level"] = json!(9);

    app.post(format!("/admin/pages/{}/revisions", page.id))
        .acting_as(&editor)
        .json(json!({ "base_revision_id": page.draft_revision_id, "content": invalid }))
        .await
        .assert_invalid(&["content.blocks.0.props.level"]);

    assert_eq!(Revision::query().count().await?, 1);

    Ok(())
}

#[laravel::test]
async fn authors_can_change_words_but_not_layout(app: Application) -> laravel::Result<()> {
    let editor = User::factory().role(Role::Editor).create().await?;
    let author = User::factory().role(Role::Author).create().await?;
    let page = new_page(&editor, "about").await?;

    let mut words = page_with_heading("Meet the team");
    words["meta"] = json!({ "description": "Who we are." });
    app.post(format!("/admin/pages/{}/revisions", page.id))
        .acting_as(&author)
        .json(json!({ "base_revision_id": page.draft_revision_id, "content": words }))
        .await
        .assert_redirect();

    let page = Document::find_or_fail(page.id).await?;
    let mut styled = words.clone();
    styled["blocks"][0]["style"] = json!({ "base": { "color": "token:color.primary" } });
    let mut extra_block = words.clone();
    extra_block["blocks"]
        .as_array_mut()
        .unwrap()
        .push(json!({ "id": "d", "type": "divider" }));
    let mut new_template = words.clone();
    new_template["template"] = json!("landing");

    for content in [styled, extra_block, new_template] {
        app.post(format!("/admin/pages/{}/revisions", page.id))
            .acting_as(&author)
            .json(json!({ "base_revision_id": page.draft_revision_id, "content": content }))
            .await
            .assert_forbidden();
    }

    assert_eq!(Revision::query().count().await?, 2);

    Ok(())
}

#[laravel::test]
async fn page_settings_update_the_title_and_address(app: Application) -> laravel::Result<()> {
    let editor = User::factory().role(Role::Editor).create().await?;
    let page = new_page(&editor, "about").await?;
    new_page(&editor, "contact").await?;

    app.put(format!("/admin/pages/{}", page.id))
        .acting_as(&editor)
        .form([("title", "About the studio"), ("slug", "about")])
        .await
        .assert_redirect_to(format!("/admin/pages/{}/edit", page.id));

    assert_eq!(Document::find_or_fail(page.id).await?.title, "About the studio");

    app.put(format!("/admin/pages/{}", page.id))
        .acting_as(&editor)
        .form([("title", "About"), ("slug", "contact")])
        .await
        .assert_invalid(&["slug"]);

    let viewer = User::factory().role(Role::Viewer).create().await?;
    app.put(format!("/admin/pages/{}", page.id))
        .acting_as(&viewer)
        .form([("title", "Hacked"), ("slug", "hacked")])
        .await
        .assert_forbidden();

    Ok(())
}
