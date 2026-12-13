use app::actions::content::{self, NewDocument};
use app::models::{Document, DocumentKind, Revision, Role, User};
use laravel::testing::prelude::*;
use serde_json::json;

async fn new_document(author: &User, kind: DocumentKind, slug: &str) -> laravel::Result<Document> {
    content::create_document(
        author,
        NewDocument {
            kind,
            title: slug.to_uppercase(),
            slug: Some(slug.into()),
            content: content::blank_page(),
        },
    )
    .await
}

#[laravel::test]
async fn everyone_can_list_pages(app: Application) -> laravel::Result<()> {
    let viewer = User::factory().role(Role::Viewer).create().await?;
    new_document(&viewer, DocumentKind::Page, "about").await?;
    new_document(&viewer, DocumentKind::Pattern, "hero").await?;

    app.get("/admin/pages")
        .acting_as(&viewer)
        .await
        .assert_ok()
        .assert_inertia()
        .component("pages/Index")
        .has_count("pages", 1)
        .equals("can.create", false);

    Ok(())
}

#[laravel::test]
async fn viewers_cannot_create_pages(app: Application) -> laravel::Result<()> {
    let viewer = User::factory().role(Role::Viewer).create().await?;

    app.get("/admin/pages/create")
        .acting_as(&viewer)
        .await
        .assert_forbidden();
    app.post("/admin/pages")
        .acting_as(&viewer)
        .form([("title", "About"), ("slug", "about")])
        .await
        .assert_forbidden();

    assert_eq!(Document::query().count().await?, 0);

    Ok(())
}

#[laravel::test]
async fn authors_can_create_pages(app: Application) -> laravel::Result<()> {
    let author = User::factory().role(Role::Author).create().await?;

    let response = app
        .post("/admin/pages")
        .acting_as(&author)
        .form([("title", "About us"), ("slug", "About/Team")])
        .await;

    let page = Document::query().first().await?.expect("the page was created");
    response.assert_redirect_to(format!("/admin/pages/{}", page.id));
    assert_eq!(page.kind, DocumentKind::Page);
    assert_eq!(page.title, "About us");
    assert_eq!(page.slug.as_deref(), Some("about/team"));
    assert_eq!(Revision::query().count().await?, 1);

    Ok(())
}

#[laravel::test]
async fn page_slugs_must_be_well_formed_and_unused_by_other_pages(app: Application) -> laravel::Result<()> {
    let editor = User::factory().role(Role::Editor).create().await?;
    new_document(&editor, DocumentKind::Page, "taken").await?;
    new_document(&editor, DocumentKind::Pattern, "free").await?;

    for slug in ["", "has space", "-leading", "trailing/", "double--dash", "taken"] {
        app.post("/admin/pages")
            .acting_as(&editor)
            .form([("title", "Page"), ("slug", slug)])
            .await
            .assert_invalid(&["slug"]);
    }

    app.post("/admin/pages")
        .acting_as(&editor)
        .form([("title", "Page"), ("slug", "free")])
        .await
        .assert_valid(&["title", "slug"]);

    Ok(())
}

#[laravel::test]
async fn a_page_shows_its_revision_history(app: Application) -> laravel::Result<()> {
    let editor = User::factory().create().await?;
    let page = new_document(&editor, DocumentKind::Page, "about").await?;
    let mut changed = content::blank_page();
    changed["meta"] = json!({ "title": "About" });
    content::commit_revision(&page, &editor, page.draft_revision_id.unwrap(), changed, None).await?;

    app.get(format!("/admin/pages/{}", page.id))
        .acting_as(&editor)
        .await
        .assert_ok()
        .assert_inertia()
        .component("pages/Show")
        .equals("page.slug", "about")
        .has_count("history", 2)
        .equals("history.0.number", 2)
        .equals("history.0.authorName", editor.name.as_str())
        .equals("workingCopy", json!(null));

    Ok(())
}

#[laravel::test]
async fn only_pages_are_shown_on_page_screens(app: Application) -> laravel::Result<()> {
    let editor = User::factory().create().await?;
    let pattern = new_document(&editor, DocumentKind::Pattern, "hero").await?;

    app.get(format!("/admin/pages/{}", pattern.id))
        .acting_as(&editor)
        .await
        .assert_not_found();

    Ok(())
}

#[laravel::test]
async fn a_revision_shows_what_it_changed(app: Application) -> laravel::Result<()> {
    let editor = User::factory().create().await?;
    let page = new_document(&editor, DocumentKind::Page, "about").await?;
    let mut changed = content::blank_page();
    changed["template"] = json!("landing");
    let revision = content::commit_revision(&page, &editor, page.draft_revision_id.unwrap(), changed, None)
        .await?
        .unwrap();

    app.get(format!("/admin/pages/{}/revisions/{}", page.id, revision.id))
        .acting_as(&editor)
        .await
        .assert_ok()
        .assert_inertia()
        .component("pages/revisions/Show")
        .equals("revision.number", 2)
        .equals("author", editor.name.as_str())
        .equals(
            "changes",
            json!([{ "op": "replace", "path": "/template", "value": "landing" }]),
        );

    Ok(())
}

#[laravel::test]
async fn revisions_are_scoped_to_their_page(app: Application) -> laravel::Result<()> {
    let editor = User::factory().create().await?;
    let about = new_document(&editor, DocumentKind::Page, "about").await?;
    let contact = new_document(&editor, DocumentKind::Page, "contact").await?;

    app.get(format!(
        "/admin/pages/{}/revisions/{}",
        about.id,
        contact.draft_revision_id.unwrap()
    ))
    .acting_as(&editor)
    .await
    .assert_not_found();

    Ok(())
}
