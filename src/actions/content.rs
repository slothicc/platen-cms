use std::collections::HashMap;

use laravel::db::{self, col};
use laravel::errors::Status;
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::time::Timestamp;
use serde::Serialize;
use serde_json::{Value, json};

use crate::blocks::{self, Bindings, ContentError, InvalidContent, SCHEMA_VERSION};
use crate::collections::{self, RECORD_SCHEMA_VERSION, RecordReference, Schema};
use crate::models::{AuthorType, Collection, Document, DocumentKind, Revision, User, WorkingCopy};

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
    validate(new.kind, None, &new.content).await?;

    insert(author, new, None).await
}

/// Creates a record in `collection`, with empty fields to fill in. Required fields are enforced from the
/// first save, so a record can be started before its details are known.
pub async fn create_record(
    author: &User,
    collection: &Collection,
    title: String,
    slug: String,
) -> laravel::Result<Document> {
    let new = NewDocument {
        kind: DocumentKind::Record,
        title,
        slug: Some(slug),
        content: collections::Schema::blank_record(),
    };

    insert(author, new, Some(collection)).await
}

async fn insert(author: &User, new: NewDocument, collection: Option<&Collection>) -> laravel::Result<Document> {
    db::transaction(async |_| {
        let mut document = create!(Document {
            kind: new.kind,
            collection_id: collection.map(|collection| collection.id),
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
            schema_version: schema_version(new.kind),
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
    validate(document.kind, document.collection_id, &content).await?;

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
            schema_version: schema_version(current.kind),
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
async fn validate(kind: DocumentKind, collection_id: Option<u64>, content: &Value) -> laravel::Result<()> {
    if kind.has_blocks() {
        let bindings = blocks::validate(content)?;
        check_bindings(bindings).await?;
    } else if kind == DocumentKind::Record {
        let collection = Collection::find_or_fail(collection_id.or_abort(422)?).await?;
        let references = collections::validate(&collection.schema, content)?;
        check_references(references).await?;
    }

    Ok(())
}

/// Repeats must bind to collections that exist, and filter, sort and bind by fields those collections have.
async fn check_bindings(bindings: Bindings) -> laravel::Result<()> {
    let mut schemas: HashMap<String, Option<Schema>> = HashMap::new();
    for repeat in &bindings.repeats {
        if !schemas.contains_key(&repeat.collection) {
            let collection = Collection::first_where(Collection::handle.eq(&repeat.collection)).await?;
            schemas.insert(
                repeat.collection.clone(),
                collection.map(|collection| collection.schema),
            );
        }
    }

    let mut errors = Vec::new();
    let mut add = |path: String, message: String| errors.push(ContentError { path, message });

    for repeat in &bindings.repeats {
        let Some(Some(schema)) = schemas.get(&repeat.collection) else {
            add(
                format!("{}/source", repeat.path),
                format!("names `{}`, which isn't a collection", repeat.collection),
            );
            continue;
        };
        for field in repeat.filter.iter().filter(|field| !schema.sortable(field)) {
            add(
                format!("{}/filter/{field}", repeat.path),
                format!("isn't a field of the {} collection", repeat.collection),
            );
        }
        if let Some(sort) = repeat.sort.as_ref().filter(|sort| !schema.sortable(sort)) {
            add(
                format!("{}/sort", repeat.path),
                format!("`{sort}` isn't a field of the {} collection", repeat.collection),
            );
        }
    }

    for prop in &bindings.props {
        if let Some(Some(schema)) = schemas.get(&prop.collection)
            && let Err(message) = schema.bindable(&prop.field)
        {
            add(prop.path.clone(), message);
        }
    }

    match errors.is_empty() {
        true => Ok(()),
        false => Err(InvalidContent { errors }.into()),
    }
}

/// Relation fields must point at records that exist, in the collection the field names.
async fn check_references(references: Vec<RecordReference>) -> laravel::Result<()> {
    let mut errors = Vec::new();

    for reference in references {
        let collection = Collection::first_where(Collection::handle.eq(&reference.collection)).await?;
        let found = match collection {
            Some(collection) => {
                Document::query()
                    .filter(
                        Document::id.eq(reference.id)
                            & Document::kind.eq(DocumentKind::Record)
                            & Document::collection_id.eq(collection.id),
                    )
                    .exists()
                    .await?
            }
            None => false,
        };

        if !found {
            errors.push(ContentError {
                path: reference.path,
                message: format!("must be a record in the {} collection", reference.collection),
            });
        }
    }

    match errors.is_empty() {
        true => Ok(()),
        false => Err(InvalidContent { errors }.into()),
    }
}

fn schema_version(kind: DocumentKind) -> i32 {
    match kind {
        DocumentKind::Record => RECORD_SCHEMA_VERSION,
        _ => SCHEMA_VERSION,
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
