use app::actions::content::{self, NewDocument, StaleRevision};
use app::models::{Document, DocumentKind, Revision, User, WorkingCopy};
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
    page["blocks"] = json!([{ "id": "b1", "type": "heading", "props": { "level": 1, "text": text } }]);
    page
}

#[laravel::test]
async fn creating_a_document_writes_its_first_revision(_app: Application) -> laravel::Result<()> {
    let author = User::factory().create().await?;

    let page = new_page(&author).await?;

    let revision = Revision::find_or_fail(page.draft_revision_id.unwrap()).await?;
    assert_eq!(revision.document_id, page.id);
    assert_eq!(revision.number, 1);
    assert_eq!(revision.content, content::blank_page());
    assert_eq!(revision.author_id, author.id);
    assert_eq!(page.created_by, Some(author.id));

    Ok(())
}

#[laravel::test]
async fn autosaving_keeps_one_working_copy_per_document(_app: Application) -> laravel::Result<()> {
    let editor = User::factory().create().await?;
    let page = new_page(&editor).await?;
    let base = page.draft_revision_id.unwrap();

    content::autosave(&page, &editor, base, with_heading("Draft one")).await?;
    let copy = content::autosave(&page, &editor, base, with_heading("Draft two")).await?;

    assert_eq!(copy.content, with_heading("Draft two"));
    assert_eq!(WorkingCopy::query().count().await?, 1);
    assert_eq!(Revision::query().count().await?, 1);

    Ok(())
}

#[laravel::test]
async fn committing_appends_a_revision_and_clears_the_working_copy(_app: Application) -> laravel::Result<()> {
    let editor = User::factory().create().await?;
    let page = new_page(&editor).await?;
    let base = page.draft_revision_id.unwrap();
    content::autosave(&page, &editor, base, with_heading("Hello")).await?;

    let revision = content::commit_revision(&page, &editor, base, with_heading("Hello"), Some("Add heading".into()))
        .await?
        .expect("a new revision");

    assert_eq!(revision.number, 2);
    assert_eq!(revision.message.as_deref(), Some("Add heading"));
    assert_eq!(
        Document::find_or_fail(page.id).await?.draft_revision_id,
        Some(revision.id)
    );
    assert_eq!(WorkingCopy::query().count().await?, 0);

    Ok(())
}

#[laravel::test]
async fn committing_unchanged_content_writes_nothing(_app: Application) -> laravel::Result<()> {
    let editor = User::factory().create().await?;
    let page = new_page(&editor).await?;
    let base = page.draft_revision_id.unwrap();

    let revision = content::commit_revision(&page, &editor, base, content::blank_page(), None).await?;

    assert!(revision.is_none());
    assert_eq!(Revision::query().count().await?, 1);

    Ok(())
}

#[laravel::test]
async fn edits_based_on_an_old_revision_are_rejected(_app: Application) -> laravel::Result<()> {
    let editor = User::factory().create().await?;
    let page = new_page(&editor).await?;
    let first = page.draft_revision_id.unwrap();
    content::commit_revision(&page, &editor, first, with_heading("Newer"), None).await?;
    let page = Document::find_or_fail(page.id).await?;

    let autosave = content::autosave(&page, &editor, first, with_heading("Stale")).await;
    let commit = content::commit_revision(&page, &editor, first, with_heading("Stale"), None).await;

    assert!(autosave.unwrap_err().is::<StaleRevision>());
    assert!(commit.unwrap_err().is::<StaleRevision>());
    assert_eq!(Revision::query().count().await?, 2);

    Ok(())
}

#[laravel::test]
async fn history_lists_revisions_newest_first_with_their_authors(_app: Application) -> laravel::Result<()> {
    let ada = User::factory().create().await?;
    let grace = User::factory().create().await?;
    let page = new_page(&ada).await?;
    content::commit_revision(&page, &grace, page.draft_revision_id.unwrap(), with_heading("Hi"), None).await?;

    let history = content::history(&page).await?;

    let entries: Vec<_> = history
        .iter()
        .map(|entry| (entry.number, entry.author_name.clone()))
        .collect();
    assert_eq!(entries, [(2, Some(grace.name)), (1, Some(ada.name))]);

    Ok(())
}

#[laravel::test]
async fn changes_are_a_json_patch_against_the_previous_revision(_app: Application) -> laravel::Result<()> {
    let editor = User::factory().create().await?;
    let page = new_page(&editor).await?;
    let first = Revision::find_or_fail(page.draft_revision_id.unwrap()).await?;
    let second = content::commit_revision(&page, &editor, first.id, with_heading("Hi"), None)
        .await?
        .unwrap();

    assert!(content::changes(&first).await?.is_none());

    let patch = serde_json::to_value(content::changes(&second).await?.unwrap())?;
    assert_eq!(
        patch,
        json!([{ "op": "add", "path": "/blocks/0", "value": with_heading("Hi")["blocks"][0] }])
    );

    Ok(())
}
