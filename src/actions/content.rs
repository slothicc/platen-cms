use laravel::db::{self, col};
use laravel::errors::Status;
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::time::Timestamp;
use serde::Serialize;
use serde_json::{Value, json};

use crate::actions::locking;
use crate::blocks::{self, ContentError, InvalidContent, SCHEMA_VERSION};
use crate::collections::{self, RECORD_SCHEMA_VERSION, RecordReference};
use crate::models::{AuthorType, Collection, Document, DocumentKind, Media, MediaKind, Revision, User, WorkingCopy};
use crate::theme;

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
    validate(new.kind, None, &new.content, false).await?;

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

/// Keeps an editor's unsaved content. It does not create a revision. Only the document's editor may write
/// to it, and each autosave keeps their lock alive.
pub async fn autosave(
    document: &Document,
    editor: &User,
    base_revision_id: u64,
    content: Value,
) -> laravel::Result<WorkingCopy> {
    locking::acquire(document, editor).await?;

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
/// Like autosaving, it needs the document's lock.
pub async fn commit_revision(
    document: &Document,
    author: &User,
    base_revision_id: u64,
    content: Value,
    message: Option<String>,
) -> laravel::Result<Option<Revision>> {
    locking::acquire(document, author).await?;

    commit(document, author, base_revision_id, content, message).await
}

/// Commits a revision without taking the lock, for the lock's own bookkeeping, which already holds it.
pub(crate) async fn commit(
    document: &Document,
    author: &User,
    base_revision_id: u64,
    content: Value,
    message: Option<String>,
) -> laravel::Result<Option<Revision>> {
    validate(document.kind, document.collection_id, &content, true).await?;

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
/// Required page fields are enforced from the first saved version, so a page can start empty.
async fn validate(
    kind: DocumentKind,
    collection_id: Option<u64>,
    content: &Value,
    required: bool,
) -> laravel::Result<()> {
    match kind {
        DocumentKind::Page => validate_page(content, required).await,
        DocumentKind::Theme => validate_theme(content).await,
        DocumentKind::Pattern => validate_pattern(content).await,
        DocumentKind::Record => {
            let collection = Collection::find_or_fail(collection_id.or_abort(422)?).await?;
            let references = collections::validate(&collection.schema, content)?;
            check_references(references).await
        }
        kind if kind.has_blocks() => {
            let mut errors: Vec<_> = blocks::validate(content)?
                .into_iter()
                .map(|binding| ContentError {
                    path: binding.path,
                    message: "can't show record values here: only pages have fields to bind to".into(),
                })
                .collect();
            if content.get("fields").is_some() {
                errors.push(ContentError {
                    path: "/fields".into(),
                    message: "is only for pages".into(),
                });
            }

            match errors.is_empty() {
                true => Ok(()),
                false => Err(InvalidContent { errors }.into()),
            }
        }
        _ => Ok(()),
    }
}

/// A theme's tokens, and that each font file is a web font in the media library.
async fn validate_theme(content: &Value) -> laravel::Result<()> {
    theme::validate(content)?;

    let mut errors = Vec::new();
    for (path, id) in theme::font_files(content) {
        let font = Media::find(id).await?;
        if !font.is_some_and(|media| media.kind() == MediaKind::Font) {
            errors.push(ContentError {
                path,
                message: "must be a font file (.woff2 or .woff) from the media library".into(),
            });
        }
    }

    match errors.is_empty() {
        true => Ok(()),
        false => Err(InvalidContent { errors }.into()),
    }
}

/// A pattern's parameters and blocks. Props bound to record fields are checked against the Pages collection,
/// since a pattern is used on pages.
async fn validate_pattern(content: &Value) -> laravel::Result<()> {
    let bindings = blocks::validate_pattern(content)?;
    let schema = Collection::pages().await?.schema;
    let mut errors = Vec::new();
    check_bindings(&schema, bindings, &mut errors);

    match errors.is_empty() {
        true => Ok(()),
        false => Err(InvalidContent { errors }.into()),
    }
}

fn check_bindings(schema: &collections::Schema, bindings: Vec<blocks::PropBinding>, errors: &mut Vec<ContentError>) {
    for binding in bindings {
        if let Err(message) = schema.bindable(&binding.field) {
            errors.push(ContentError {
                path: binding.path,
                message,
            });
        }
    }
}

/// Every `pattern` block on the page: its path, id and props, however deeply it is nested.
fn pattern_instances<'a>(blocks: &'a [Value], path: &str, found: &mut Vec<(String, &'a str, &'a Value)>) {
    for (index, block) in blocks.iter().enumerate() {
        let at = format!("{path}/{index}");
        if block.get("type").and_then(Value::as_str) == Some("pattern")
            && let Some(id) = block.get("id").and_then(Value::as_str)
        {
            found.push((at.clone(), id, block.get("props").unwrap_or(&Value::Null)));
        }
        if let Some(children) = block.get("children").and_then(Value::as_array) {
            pattern_instances(children, &format!("{at}/children"), found);
        }
    }
}

/// A pattern instance must name an existing pattern, give each parameter a value that fits it, and, with
/// those values, expand into blocks that are themselves valid.
async fn check_patterns(
    content: &Value,
    pages: &collections::Schema,
    errors: &mut Vec<ContentError>,
) -> laravel::Result<()> {
    let blocks = content
        .get("blocks")
        .and_then(Value::as_array)
        .map(Vec::as_slice)
        .unwrap_or_default();
    let mut instances = Vec::new();
    pattern_instances(blocks, "/blocks", &mut instances);

    for (path, id, props) in instances {
        let at = |suffix: &str| format!("{path}/props/{suffix}");
        let pattern_id = props
            .get("pattern")
            .and_then(Value::as_str)
            .and_then(|id| id.parse::<Uuid>().ok());
        let pattern = match pattern_id {
            Some(uuid) => Document::find(uuid)
                .await?
                .filter(|document| document.kind == DocumentKind::Pattern),
            None => None,
        };
        let draft = match pattern.and_then(|pattern| pattern.draft_revision_id) {
            Some(revision) => Revision::find(revision).await?,
            None => None,
        };
        let Some(revision) = draft else {
            errors.push(ContentError {
                path: at("pattern"),
                message: "isn't a pattern on this site".into(),
            });
            continue;
        };

        // A parameter with no value of its own shows the pattern's default...
        let schema = blocks::parameters(&revision.content)?;
        let mut values = revision
            .content
            .get("defaults")
            .and_then(Value::as_object)
            .cloned()
            .unwrap_or_default();
        match props.get("values") {
            Some(Value::Object(given)) => values.extend(given.clone()),
            Some(Value::Null) | None => {}
            Some(_) => {
                errors.push(ContentError {
                    path: at("values"),
                    message: "must be an object of parameter values".into(),
                });
                continue;
            }
        }
        let values = Value::Object(values);
        if let Err(invalid) = collections::validate_fields(&schema, &values, true) {
            errors.extend(invalid.errors.into_iter().map(|error| ContentError {
                path: error.path.replacen("/fields", &at("values"), 1),
                message: error.message,
            }));
            continue;
        }

        let root = revision.content.get("blocks").and_then(|blocks| blocks.get(0));
        let values = values.as_object().cloned().unwrap_or_default();
        let Some(root) = root else { continue };

        match blocks::validate_blocks(&[blocks::expand(root, id, &values)]) {
            Ok(bindings) => check_bindings(pages, bindings, errors),
            Err(invalid) => {
                // The values are fine alone but not in this pattern, such as text that is too long for a heading...
                for error in invalid.errors {
                    let inside = error.path.strip_prefix("/blocks/0").unwrap_or(&error.path);
                    let message = format!("doesn't fit the pattern, where `{inside}` {}", error.message);
                    errors.push(ContentError {
                        path: at("values"),
                        message,
                    });
                }
            }
        }
    }

    Ok(())
}

/// A page's blocks, its field values against the Pages collection's schema, and the props bound to them.
async fn validate_page(content: &Value, required: bool) -> laravel::Result<()> {
    let bindings = blocks::validate(content)?;
    let schema = Collection::pages().await?.schema;
    let fields = content.get("fields").cloned().unwrap_or_else(|| json!({}));

    let mut errors = Vec::new();
    let references = collections::validate_fields(&schema, &fields, required).unwrap_or_else(|invalid| {
        errors.extend(invalid.errors);
        Vec::new()
    });
    check_bindings(&schema, bindings, &mut errors);
    check_patterns(content, &schema, &mut errors).await?;

    match errors.is_empty() {
        true => check_references(references).await,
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
        DocumentKind::Theme => theme::SCHEMA_VERSION,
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
