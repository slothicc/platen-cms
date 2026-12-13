use laravel::model::model;
use laravel::str::Uuid;
use laravel::time::Timestamp;

/// An editor's unsaved changes to a document, kept between autosaves until they commit a revision.
#[model]
pub struct WorkingCopy {
    #[key]
    pub document_id: Uuid,
    pub user_id: u64,
    pub base_revision_id: u64,
    pub content: serde_json::Value,
    pub updated_at: Timestamp,
}
