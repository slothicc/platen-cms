use app::actions::content::{self, NewDocument};
use app::actions::locking;
use app::models::{
    Collection, Document, DocumentKind, EditLock, LockRequest, LockRequestStatus, Revision, Role, User, WorkingCopy,
};
use app::workflows::{LockTakeover, lock_takeover};
use laravel::model::create;
use laravel::testing::prelude::*;
use serde_json::{Value, json};

async fn new_page(author: &User) -> laravel::Result<Document> {
    content::create_document(
        author,
        NewDocument {
            kind: DocumentKind::Page,
            title: "About".into(),
            slug: Some("about".into()),
            content: content::blank_page(),
        },
    )
    .await
}

fn with_heading(text: &str) -> Value {
    let mut page = content::blank_page();
    page["blocks"] = json!([{ "id": "h", "type": "heading", "props": { "level": 1, "text": text } }]);
    page
}

async fn editors() -> laravel::Result<(User, User)> {
    let sam = User::factory().role(Role::Editor).create().await?;
    let alex = User::factory().role(Role::Editor).create().await?;

    Ok((sam, alex))
}

async fn open(app: &Application, page: &Document, user: &User) {
    app.get(format!("/admin/pages/{}/edit", page.id))
        .acting_as(user)
        .await
        .assert_ok();
}

async fn autosave(app: &Application, page: &Document, user: &User, content: Value) -> laravel::testing::TestResponse {
    app.put(format!("/admin/pages/{}/working-copy", page.id))
        .acting_as(user)
        .json(json!({ "base_revision_id": page.draft_revision_id, "content": content }))
        .await
}

async fn ask(app: &Application, page: &Document, user: &User) -> u64 {
    let response = app
        .post(format!("/admin/documents/{}/lock-requests", page.id))
        .acting_as(user)
        .await;
    response.assert_ok();

    response.json()["id"].as_u64().unwrap()
}

async fn holder(page: &Document) -> laravel::Result<Option<u64>> {
    Ok(EditLock::first_where(EditLock::document_id.eq(page.id))
        .await?
        .map(|lock| lock.user_id))
}

#[laravel::test]
async fn opening_the_editor_takes_the_lock_and_others_see_who_has_it(app: Application) -> laravel::Result<()> {
    let (sam, alex) = editors().await?;
    let page = new_page(&sam).await?;

    app.get(format!("/admin/pages/{}/edit", page.id))
        .acting_as(&sam)
        .await
        .assert_inertia()
        .equals("lock.mine", true)
        .equals("lock.holder", Value::Null);

    app.get(format!("/admin/pages/{}/edit", page.id))
        .acting_as(&alex)
        .await
        .assert_inertia()
        .equals("lock.mine", false)
        .equals("lock.holder.name", sam.name.clone())
        .equals("lock.request", Value::Null);

    assert_eq!(holder(&page).await?, Some(sam.id));

    Ok(())
}

#[laravel::test]
async fn only_the_editor_holding_the_lock_can_save(app: Application) -> laravel::Result<()> {
    let (sam, alex) = editors().await?;
    let page = new_page(&sam).await?;
    open(&app, &page, &sam).await;

    autosave(&app, &page, &alex, with_heading("Mine now"))
        .await
        .assert_status(423);

    app.post(format!("/admin/pages/{}/revisions", page.id))
        .acting_as(&alex)
        .json(json!({ "base_revision_id": page.draft_revision_id, "content": with_heading("Mine now") }))
        .await
        .assert_invalid(&["content"]);

    app.put(format!("/admin/pages/{}", page.id))
        .acting_as(&alex)
        .json(json!({ "title": "Renamed", "slug": "renamed" }))
        .await
        .assert_status(423);

    autosave(&app, &page, &sam, with_heading("Still mine"))
        .await
        .assert_ok();
    assert_eq!(Revision::query().count().await?, 1);

    Ok(())
}

#[laravel::test]
async fn a_quiet_editors_lock_passes_on_with_their_changes_kept(app: Application) -> laravel::Result<()> {
    let (sam, alex) = editors().await?;
    let page = new_page(&sam).await?;
    open(&app, &page, &sam).await;
    autosave(&app, &page, &sam, with_heading("Half done")).await.assert_ok();

    app.travel(3.minutes());

    app.get(format!("/admin/pages/{}/edit", page.id))
        .acting_as(&alex)
        .await
        .assert_inertia()
        .equals("lock.mine", true)
        .equals("draft.number", 2)
        .equals("draft.content", with_heading("Half done"))
        .equals("workingCopy", Value::Null);

    let kept = Revision::first_where(Revision::number.eq(2)).await?.unwrap();
    assert_eq!(kept.author_id, sam.id);
    assert_eq!(kept.message.as_deref(), Some("Kept when the editor went quiet"));
    assert_eq!(holder(&page).await?, Some(alex.id));

    Ok(())
}

#[laravel::test]
async fn heartbeats_keep_the_lock_and_bring_requests_to_its_holder(app: Application) -> laravel::Result<()> {
    let (sam, alex) = editors().await?;
    let page = new_page(&sam).await?;
    open(&app, &page, &sam).await;
    open(&app, &page, &alex).await;
    let request = ask(&app, &page, &alex).await;

    assert_eq!(
        ask(&app, &page, &alex).await,
        request,
        "asking twice reuses the waiting request"
    );

    app.travel(90.seconds());

    app.post("/admin/heartbeat")
        .acting_as(&sam)
        .json(json!({ "editing": page.id }))
        .await
        .assert_ok()
        .assert_json_matches(|json| {
            json.equals("lock.mine", true)
                .has_count("incoming", 1)
                .first("incoming", |incoming| {
                    incoming
                        .equals("id", request)
                        .equals("documentId", page.id.to_string())
                        .equals("documentTitle", "About")
                        .equals("requester", alex.name.clone())
                        .etc()
                })
                .etc()
        });

    app.travel(90.seconds());

    app.post("/admin/heartbeat")
        .acting_as(&alex)
        .json(json!({ "watching": [page.id], "requests": [request] }))
        .await
        .assert_json_matches(|json| {
            json.equals("lock", Value::Null)
                .equals(&format!("editors.{}.name", page.id), sam.name.clone())
                .equals("requests", json!([{ "id": request, "status": "pending" }]))
                .equals("incoming", json!([]))
        });

    Ok(())
}

#[laravel::test]
async fn accepting_hands_the_page_over_and_keeps_the_editors_changes(app: Application) -> laravel::Result<()> {
    let (sam, alex) = editors().await?;
    let page = new_page(&sam).await?;
    open(&app, &page, &sam).await;
    autosave(&app, &page, &sam, with_heading("Sam's draft"))
        .await
        .assert_ok();
    let request = ask(&app, &page, &alex).await;

    app.put(format!("/admin/lock-requests/{request}"))
        .acting_as(&sam)
        .json(json!({ "answer": "accept", "resolution": "keep" }))
        .await
        .assert_ok();

    assert_eq!(holder(&page).await?, Some(alex.id));
    let kept = Revision::first_where(Revision::number.eq(2)).await?.unwrap();
    assert_eq!(kept.content, with_heading("Sam's draft"));
    assert_eq!(kept.message, Some(format!("Kept when handing over to {}", alex.name)));
    assert!(WorkingCopy::find(page.id).await?.is_none());

    let request = LockRequest::find_or_fail(request).await?;
    assert_eq!(request.status, LockRequestStatus::Accepted);

    app.post("/admin/heartbeat")
        .acting_as(&sam)
        .json(json!({ "editing": page.id }))
        .await
        .assert_json_path("lock.mine", false);

    Ok(())
}

#[laravel::test]
async fn accepting_can_discard_the_editors_changes(app: Application) -> laravel::Result<()> {
    let (sam, alex) = editors().await?;
    let page = new_page(&sam).await?;
    open(&app, &page, &sam).await;
    autosave(&app, &page, &sam, with_heading("Never mind"))
        .await
        .assert_ok();
    let request = ask(&app, &page, &alex).await;

    app.put(format!("/admin/lock-requests/{request}"))
        .acting_as(&sam)
        .json(json!({ "answer": "accept", "resolution": "discard" }))
        .await
        .assert_ok();

    assert_eq!(holder(&page).await?, Some(alex.id));
    assert!(WorkingCopy::find(page.id).await?.is_none());
    assert_eq!(Revision::query().count().await?, 1);

    Ok(())
}

#[laravel::test]
async fn changes_that_cannot_be_saved_yet_are_handed_over_unsaved(app: Application) -> laravel::Result<()> {
    let (sam, alex) = editors().await?;
    let page = new_page(&sam).await?;
    let mut invalid = content::blank_page();
    invalid["blocks"] = json!([{ "id": "h", "type": "heading", "props": { "level": 9, "text": "Oops" } }]);
    open(&app, &page, &sam).await;
    autosave(&app, &page, &sam, invalid.clone()).await.assert_ok();
    let request = ask(&app, &page, &alex).await;

    app.put(format!("/admin/lock-requests/{request}"))
        .acting_as(&sam)
        .json(json!({ "answer": "accept", "resolution": "keep" }))
        .await
        .assert_ok();

    assert_eq!(Revision::query().count().await?, 1);
    app.get(format!("/admin/pages/{}/edit", page.id))
        .acting_as(&alex)
        .await
        .assert_inertia()
        .equals("workingCopy.content", invalid)
        .equals("workingCopy.mine", false);

    Ok(())
}

#[laravel::test]
async fn declining_keeps_the_lock_and_tells_the_requester(app: Application) -> laravel::Result<()> {
    let (sam, alex) = editors().await?;
    let page = new_page(&sam).await?;
    open(&app, &page, &sam).await;
    let request = ask(&app, &page, &alex).await;

    app.put(format!("/admin/lock-requests/{request}"))
        .acting_as(&sam)
        .json(json!({ "answer": "deny" }))
        .await
        .assert_ok();

    assert_eq!(holder(&page).await?, Some(sam.id));
    app.post("/admin/heartbeat")
        .acting_as(&alex)
        .json(json!({ "requests": [request] }))
        .await
        .assert_json_path("requests.0.status", "denied");

    app.put(format!("/admin/lock-requests/{request}"))
        .acting_as(&sam)
        .json(json!({ "answer": "accept", "resolution": "keep" }))
        .await
        .assert_status(409);

    Ok(())
}

#[laravel::test]
async fn only_the_lock_holder_answers_requests(app: Application) -> laravel::Result<()> {
    let (sam, alex) = editors().await?;
    let page = new_page(&sam).await?;
    open(&app, &page, &sam).await;
    let request = ask(&app, &page, &alex).await;

    app.put(format!("/admin/lock-requests/{request}"))
        .acting_as(&alex)
        .json(json!({ "answer": "accept", "resolution": "keep" }))
        .await
        .assert_forbidden();

    assert_eq!(holder(&page).await?, Some(sam.id));

    Ok(())
}

#[laravel::test]
async fn nobody_needs_to_ask_for_a_page_nobody_is_editing(app: Application) -> laravel::Result<()> {
    let (sam, alex) = editors().await?;
    let page = new_page(&sam).await?;

    app.post(format!("/admin/documents/{}/lock-requests", page.id))
        .acting_as(&alex)
        .await
        .assert_status(409);

    Ok(())
}

#[laravel::test]
async fn unanswered_requests_expire(app: Application) -> laravel::Result<()> {
    let (sam, alex) = editors().await?;
    let page = new_page(&sam).await?;
    let lock = locking::acquire(&page, &sam).await?;
    let request = create!(LockRequest {
        document_id: page.id,
        lock_id: lock.id,
        requester_id: alex.id,
        ..
    })
    .await?;

    let run = app.workflow(LockTakeover { request_id: request.id }).await;
    run.assert_waiting_for(lock_takeover::answered(request.id));

    app.travel(61.seconds());
    run.advance().await.assert_completed();

    let request = LockRequest::find_or_fail(request.id).await?;
    assert_eq!(request.status, LockRequestStatus::Expired);
    assert_eq!(holder(&page).await?, Some(sam.id));

    Ok(())
}

#[laravel::test]
async fn leaving_the_editor_lets_go_but_keeps_unsaved_changes(app: Application) -> laravel::Result<()> {
    let (sam, alex) = editors().await?;
    let page = new_page(&sam).await?;
    open(&app, &page, &sam).await;
    autosave(&app, &page, &sam, with_heading("Back soon")).await.assert_ok();
    let request = ask(&app, &page, &alex).await;

    app.delete(format!("/admin/documents/{}/lock", page.id))
        .acting_as(&sam)
        .await
        .assert_no_content();

    assert_eq!(holder(&page).await?, None);
    assert!(WorkingCopy::find(page.id).await?.is_some());
    let request = LockRequest::find_or_fail(request).await?;
    assert_eq!(request.status, LockRequestStatus::Cancelled);

    Ok(())
}

#[laravel::test]
async fn the_sweeper_ends_quiet_locks_and_keeps_their_changes(app: Application) -> laravel::Result<()> {
    let (sam, alex) = editors().await?;
    let page = new_page(&sam).await?;
    let other = content::create_document(
        &alex,
        NewDocument {
            kind: DocumentKind::Page,
            title: "Contact".into(),
            slug: Some("contact".into()),
            content: content::blank_page(),
        },
    )
    .await?;
    open(&app, &page, &sam).await;
    autosave(&app, &page, &sam, with_heading("Left open")).await.assert_ok();

    app.travel(90.seconds());
    open(&app, &other, &alex).await;
    app.travel(60.seconds());

    locking::sweep().await?;

    assert_eq!(holder(&page).await?, None);
    assert_eq!(holder(&other).await?, Some(alex.id));
    let page = Document::find_or_fail(page.id).await?;
    let draft = Revision::find_or_fail(page.draft_revision_id.unwrap()).await?;
    assert_eq!(draft.content, with_heading("Left open"));

    Ok(())
}

#[laravel::test]
async fn lists_show_who_is_editing(app: Application) -> laravel::Result<()> {
    let (sam, alex) = editors().await?;
    let page = new_page(&sam).await?;
    open(&app, &page, &sam).await;

    app.get("/admin/pages")
        .acting_as(&alex)
        .await
        .assert_inertia()
        .equals(&format!("editors.{}.name", page.id), sam.name.clone());

    app.get(format!("/admin/pages/{}", page.id))
        .acting_as(&alex)
        .await
        .assert_inertia()
        .equals("editor.name", sam.name.clone());

    Ok(())
}

#[laravel::test]
async fn records_are_locked_and_autosaved_like_pages(app: Application) -> laravel::Result<()> {
    let (sam, alex) = editors().await?;
    let team = Collection::factory()
        .schema(json!({ "fields": [{ "handle": "role", "label": "Role", "type": "text", "required": true }] }))
        .create()
        .await?;
    let ada = content::create_record(&sam, &team, "Ada".into(), "ada".into()).await?;
    let edit = format!("/admin/collections/{}/records/{}/edit", team.handle, ada.id);
    let working_copy = format!("/admin/collections/{}/records/{}/working-copy", team.handle, ada.id);

    app.get(&edit)
        .acting_as(&sam)
        .await
        .assert_inertia()
        .equals("lock.mine", true);

    app.put(&working_copy)
        .acting_as(&sam)
        .json(json!({ "base_revision_id": ada.draft_revision_id, "fields": { "role": "Math" } }))
        .await
        .assert_ok();

    app.put(&working_copy)
        .acting_as(&alex)
        .json(json!({ "base_revision_id": ada.draft_revision_id, "fields": { "role": "Poet" } }))
        .await
        .assert_status(423);

    app.get(&edit)
        .acting_as(&alex)
        .await
        .assert_inertia()
        .equals("lock.mine", false)
        .equals("lock.holder.name", sam.name.clone())
        .equals("workingCopy.fields.role", "Math")
        .equals("workingCopy.mine", false);

    app.get(&edit)
        .acting_as(&sam)
        .await
        .assert_inertia()
        .equals("workingCopy.fields.role", "Math")
        .equals("workingCopy.mine", true);

    Ok(())
}

#[laravel::test]
async fn reopening_shows_a_request_only_while_its_lock_lasts(app: Application) -> laravel::Result<()> {
    let (sam, alex) = editors().await?;
    let page = new_page(&sam).await?;
    open(&app, &page, &sam).await;
    let request = ask(&app, &page, &alex).await;

    app.get(format!("/admin/pages/{}/edit", page.id))
        .acting_as(&alex)
        .await
        .assert_inertia()
        .equals("lock.request", json!({ "id": request, "status": "pending" }));

    let old = EditLock::first_where(EditLock::document_id.eq(page.id)).await?.unwrap();
    EditLock::query().filter(EditLock::id.eq(old.id)).delete().await?;
    let robin = User::factory().role(Role::Editor).create().await?;
    open(&app, &page, &robin).await;

    app.get(format!("/admin/pages/{}/edit", page.id))
        .acting_as(&alex)
        .await
        .assert_inertia()
        .equals("lock.holder.name", robin.name.clone())
        .equals("lock.request", Value::Null);

    Ok(())
}
