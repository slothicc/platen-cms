use laravel::db::{self, col};
use laravel::errors::Status;
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::time::Timestamp;
use serde::Serialize;
use serde_json::{Value, json};

use crate::blocks::{self, SCHEMA_VERSION};
use crate::models::{AuthorType, Document, DocumentKind, Revision, User, WorkingCopy};

/// Raised when someone saved the document after the caller started from an older revision.
#[derive(Debug, thiserror::Error, Status)]
#[error("This document has changed since you started editing. Reload it to see the latest version.")]
#[status(409)]
pub struct StaleRevision;

/// Raised when someone working in content mode changes a page's layout or styling.
#[derive(Debug, thiserror::Error, Status)]
#[error("Your role can change text and images, but not the page's layout or styling.")]
#[status(403)]
pub struct LayoutLocked;

pub fn blank_page() -> Value {
    json!({
        "schema_version": SCHEMA_VERSION,
        "template": "default",
        "meta": {},
        "blocks": [],
    })
}

pub struct NewDocument {
    pub kind: DocumentKind,
    pub title: String,
    pub slug: Option<String>,
    pub content: Value,
}

/// Creates a document together with its first revision, so every document always has a draft.
pub async fn create_document(author: &User, new: NewDocument) -> laravel::Result<Document> {
    validate(new.kind, &new.content)?;

    db::transaction(async |_| {
        let mut document = create!(Document {
            kind: new.kind,
            title: new.title,
            slug: new.slug,
            created_by: author.id,
            ..
        })
        .await?;

        let revision = create!(Revision {
            document_id: document.id,
            number: 1,
            content: new.content,
            schema_version: SCHEMA_VERSION,
            author_type: AuthorType::User,
            author_id: author.id,
            message: "Created",
            ..
        })
        .await?;

        update!(document {
            draft_revision_id: revision.id
        })
        .await?;

        Ok(document)
    })
    .await
}

/// Keeps an editor's unsaved content. It does not create a revision.
pub async fn autosave(
    document: &Document,
    editor: &User,
    base_revision_id: u64,
    content: Value,
) -> laravel::Result<WorkingCopy> {
    if document.draft_revision_id != Some(base_revision_id) {
        return Err(StaleRevision.into());
    }

    WorkingCopy::update_or_create(
        WorkingCopy::document_id.eq(document.id),
        create!(WorkingCopy {
            user_id: editor.id,
            base_revision_id,
            content,
            updated_at: laravel::now(),
            ..
        }),
    )
    .await
}

/// Saves `content` as the document's next revision and clears the working copy it came from.
/// Returns `None` when the content matches the current draft, so no empty revision is written.
pub async fn commit_revision(
    document: &Document,
    author: &User,
    base_revision_id: u64,
    content: Value,
    message: Option<String>,
) -> laravel::Result<Option<Revision>> {
    validate(document.kind, &content)?;

    db::transaction(async |_| {
        let mut current = Document::query()
            .filter(Document::id.eq(document.id))
            .lock_for_update()
            .first()
            .await?
            .or_abort(404)?;

        if current.draft_revision_id != Some(base_revision_id) {
            return Err(StaleRevision.into());
        }

        WorkingCopy::query()
            .filter(WorkingCopy::document_id.eq(current.id))
            .delete()
            .await?;

        let head = Revision::find_or_fail(base_revision_id).await?;

        if head.content == content {
            return Ok(None);
        }

        if !author.can_design() && blocks::layout(&head.content) != blocks::layout(&content) {
            return Err(LayoutLocked.into());
        }

        let revision = create!(Revision {
            document_id: current.id,
            number: head.number + 1,
            content,
            schema_version: SCHEMA_VERSION,
            author_type: AuthorType::User,
            author_id: author.id,
            message,
            ..
        })
        .await?;

        update!(current {
            draft_revision_id: revision.id
        })
        .await?;

        Ok(Some(revision))
    })
    .await
}

/// Every revision must be valid for its kind. Unsaved working copies may be mid-edit, so they aren't checked.
fn validate(kind: DocumentKind, content: &Value) -> Result<(), blocks::InvalidContent> {
    match kind.has_blocks() {
        true => blocks::validate(content),
        false => Ok(()),
    }
}

#[derive(Debug, Serialize, db::FromRow)]
#[serde(rename_all = "camelCase")]
pub struct HistoryEntry {
    pub id: i64,
    pub number: i32,
    pub message: Option<String>,
    pub author_type: String,
    pub author_name: Option<String>,
    pub created_at: Timestamp,
}

/// A document's revisions, newest first, without their content.
pub async fn history(document: &Document) -> laravel::Result<Vec<HistoryEntry>> {
    db::table("revisions as r")
        .left_join(
            "users as u",
            col("u.id").eq(col("r.author_id")) & col("r.author_type").eq("user"),
        )
        .filter(col("r.document_id").eq(document.id))
        .select([
            "r.id",
            "r.number",
            "r.message",
            "r.author_type",
            "u.name as author_name",
            "r.created_at",
        ])
        .order_by(col("r.number").desc())
        .get()
        .await
}

/// What `revision` changed relative to the revision before it, as an RFC 6902 JSON Patch.
/// The first revision has nothing to compare against, so it has no changes.
pub async fn changes(revision: &Revision) -> laravel::Result<Option<json_patch::Patch>> {
    let previous = Revision::query()
        .filter(Revision::document_id.eq(revision.document_id) & Revision::number.eq(revision.number - 1))
        .first()
        .await?;

    Ok(previous.map(|previous| json_patch::diff(&previous.content, &revision.content)))
}
