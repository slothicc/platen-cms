use laravel::db::seeder;
use laravel::model::create;
use serde_json::json;

use crate::actions::content::{self, NewDocument};
use crate::models::{DocumentKind, Role, User};

#[seeder(default, without_events)]
pub async fn database() -> laravel::Result<()> {
    let admin = create!(User::factory().admin() {
        name: "Test User",
        email: "test@example.com",
    })
    .await?;

    for role in [Role::Editor, Role::Author, Role::Viewer] {
        User::factory().role(role).create().await?;
    }

    about_page(&admin).await
}

/// A page with a short history, so the revision screens have something to show.
async fn about_page(author: &User) -> laravel::Result<()> {
    let page = content::create_document(
        author,
        NewDocument {
            kind: DocumentKind::Page,
            title: "About us".into(),
            slug: Some("about".into()),
            content: content::blank_page(),
        },
    )
    .await?;

    let mut draft = content::blank_page();
    draft["meta"] = json!({ "title": "About us", "description": "Who we are and what we do." });
    draft["blocks"] = json!([
        { "id": "b1", "type": "section", "props": {}, "children": [
            { "id": "b2", "type": "heading", "props": { "level": 1, "text": "About us" } },
        ] },
    ]);
    let second = content::commit_revision(
        &page,
        author,
        page.draft_revision_id.unwrap_or_default(),
        draft.clone(),
        Some("Add a heading".into()),
    )
    .await?
    .expect("the content changed");

    draft["blocks"][0]["children"][0]["props"]["text"] = json!("Meet the team");
    draft["blocks"][0]["children"]
        .as_array_mut()
        .expect("children is a list")
        .push(
            json!({ "id": "b3", "type": "text", "props": { "content": { "type": "doc", "content": [
            { "type": "paragraph", "content": [{ "type": "text", "text": "We build calm, fast websites." }] },
        ] } } }),
        );
    content::commit_revision(&page, author, second.id, draft, Some("Rewrite the intro".into())).await?;

    Ok(())
}
