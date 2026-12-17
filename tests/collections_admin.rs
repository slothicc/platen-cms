use app::actions::content;
use app::models::{Collection, Document, Revision, Role, User};
use laravel::testing::prelude::*;
use serde_json::json;

fn team_schema() -> serde_json::Value {
    json!({ "fields": [
        { "handle": "role", "label": "Role", "type": "text", "required": true },
        { "handle": "bio", "label": "Bio", "type": "rich_text" },
    ] })
}

#[laravel::test]
async fn admins_define_collections(app: Application) -> laravel::Result<()> {
    let admin = User::factory().admin().create().await?;

    app.post("/admin/collections")
        .acting_as(&admin)
        .json(json!({
            "name": "Team members",
            "singular_name": "Team member",
            "handle": "team",
            "icon": "users",
            "route_pattern": "/team/{slug}",
            "schema": team_schema(),
        }))
        .await
        .assert_redirect_to("/admin/collections/team/edit");

    let team = Collection::first_where(Collection::handle.eq("team")).await?.unwrap();
    assert_eq!(team.name, "Team members");
    assert_eq!(team.schema.fields.len(), 2);
    assert_eq!(team.route_pattern.as_deref(), Some("/team/{slug}"));

    // Collection screens send their own `collections`, which mustn't replace the navigation's...
    for url in ["/admin", "/admin/collections/team/edit"] {
        app.get(url).acting_as(&admin).await.assert_inertia().satisfies(
            "navCollections",
            |collections: Vec<serde_json::Value>| {
                collections.contains(&json!({ "handle": "team", "name": "Team members", "icon": "users" }))
            },
        );
    }

    Ok(())
}

#[laravel::test]
async fn schema_problems_come_back_on_the_field_they_concern(app: Application) -> laravel::Result<()> {
    let admin = User::factory().admin().create().await?;

    app.post("/admin/collections")
        .acting_as(&admin)
        .json(json!({
            "name": "Events",
            "singular_name": "Event",
            "handle": "events",
            "schema": { "fields": [
                { "handle": "venue", "label": "Venue", "type": "relation", "collection": "venues" },
                { "handle": "venue", "label": "Again", "type": "text" },
            ] },
        }))
        .await
        .assert_invalid(&["schema.fields.0.collection", "schema.fields.1.handle"]);

    assert!(
        Collection::first_where(Collection::handle.eq("events"))
            .await?
            .is_none()
    );

    Ok(())
}

#[laravel::test]
async fn only_admins_manage_collections(app: Application) -> laravel::Result<()> {
    let editor = User::factory().role(Role::Editor).create().await?;
    let team = Collection::factory().create().await?;

    app.get("/admin/collections")
        .acting_as(&editor)
        .await
        .assert_forbidden();
    app.get(format!("/admin/collections/{}/edit", team.handle))
        .acting_as(&editor)
        .await
        .assert_forbidden();
    app.post("/admin/collections")
        .acting_as(&editor)
        .json(json!({ "name": "X", "singular_name": "X", "handle": "x", "schema": { "fields": [] } }))
        .await
        .assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn collections_with_records_cannot_be_removed(app: Application) -> laravel::Result<()> {
    let admin = User::factory().admin().create().await?;
    let team = Collection::factory().create().await?;
    let empty = Collection::factory().create().await?;
    content::create_record(&admin, &team, "Ada".into(), "ada".into()).await?;

    app.delete(format!("/admin/collections/{}", team.handle))
        .acting_as(&admin)
        .await
        .assert_status(409);
    app.delete(format!("/admin/collections/{}", empty.handle))
        .acting_as(&admin)
        .await
        .assert_redirect_to("/admin/collections");

    assert!(Collection::find(empty.id).await?.is_none());

    Ok(())
}

#[laravel::test]
async fn built_in_collections_cannot_be_removed(app: Application) -> laravel::Result<()> {
    let admin = User::factory().admin().create().await?;

    app.delete("/admin/collections/tags")
        .acting_as(&admin)
        .await
        .assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn editors_create_and_save_records(app: Application) -> laravel::Result<()> {
    let editor = User::factory().role(Role::Editor).create().await?;
    let team = Collection::factory().schema(team_schema()).create().await?;

    let response = app
        .post(format!("/admin/collections/{}/records", team.handle))
        .acting_as(&editor)
        .json(json!({ "title": "Ada Lovelace", "slug": "ada" }))
        .await;
    let ada = Document::first_where(Document::slug.eq("ada")).await?.unwrap();
    response.assert_redirect_to(format!("/admin/collections/{}/records/{}/edit", team.handle, ada.id));

    let bio = json!({ "type": "doc", "content": [{ "type": "paragraph", "content": [
        { "type": "text", "text": "Wrote the " },
        { "type": "text", "text": "first", "marks": [{ "type": "bold" }] },
        { "type": "text", "text": " program." },
    ] }] });

    app.put(format!("/admin/collections/{}/records/{}", team.handle, ada.id))
        .acting_as(&editor)
        .json(json!({
            "base_revision_id": ada.draft_revision_id,
            "title": "Ada King",
            "slug": "ada-king",
            "fields": { "role": "Mathematician", "bio": bio },
        }))
        .await
        .assert_redirect();

    let ada = Document::find_or_fail(ada.id).await?;
    assert_eq!(ada.title, "Ada King");
    assert_eq!(ada.slug.as_deref(), Some("ada-king"));
    let draft = Revision::find_or_fail(ada.draft_revision_id.unwrap()).await?;
    assert_eq!(draft.number, 2);
    assert_eq!(draft.content["fields"]["bio"], bio);

    app.get(format!("/admin/collections/{}/records/{}/edit", team.handle, ada.id))
        .acting_as(&editor)
        .await
        .assert_inertia()
        .component("collections/records/Edit")
        .equals("draft.fields.role", "Mathematician");

    Ok(())
}

#[laravel::test]
async fn invalid_records_come_back_with_errors_on_their_fields(app: Application) -> laravel::Result<()> {
    let editor = User::factory().role(Role::Editor).create().await?;
    let team = Collection::factory().schema(team_schema()).create().await?;
    let ada = content::create_record(&editor, &team, "Ada".into(), "ada".into()).await?;
    content::create_record(&editor, &team, "Grace".into(), "grace".into()).await?;

    app.put(format!("/admin/collections/{}/records/{}", team.handle, ada.id))
        .acting_as(&editor)
        .json(json!({
            "base_revision_id": ada.draft_revision_id,
            "title": "Ada",
            "slug": "grace",
            "fields": {},
        }))
        .await
        .assert_invalid(&["slug"]);

    app.put(format!("/admin/collections/{}/records/{}", team.handle, ada.id))
        .acting_as(&editor)
        .json(json!({ "base_revision_id": ada.draft_revision_id, "title": "Ada", "slug": "ada", "fields": {} }))
        .await
        .assert_invalid(&["content.fields.role"]);

    Ok(())
}

#[laravel::test]
async fn records_are_only_found_in_their_own_collection(app: Application) -> laravel::Result<()> {
    let editor = User::factory().role(Role::Editor).create().await?;
    let team = Collection::factory().create().await?;
    let events = Collection::factory().create().await?;
    let ada = content::create_record(&editor, &team, "Ada".into(), "ada".into()).await?;

    app.get(format!("/admin/collections/{}/records/{}/edit", events.handle, ada.id))
        .acting_as(&editor)
        .await
        .assert_not_found();

    Ok(())
}
