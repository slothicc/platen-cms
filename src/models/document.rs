use laravel::auth::policy;
use laravel::model::{BelongsTo, HasMany, HasOne, model};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

use crate::models::{Collection, Revision, Role, User, WorkingCopy};

/// Anything editable in Platen. Content lives in revisions; the document holds identity and pointers.
#[model]
pub struct Document {
    pub id: Uuid,
    pub kind: DocumentKind,
    pub collection_id: Option<u64>,
    pub slug: Option<String>,
    pub title: String,
    pub draft_revision_id: Option<u64>,
    pub published_revision_id: Option<u64>,
    pub created_by: Option<u64>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,

    #[belongs_to]
    pub collection: BelongsTo<Option<Collection>>,
    #[has_many]
    pub revisions: HasMany<Revision>,
    #[has_one]
    pub working_copy: HasOne<Option<WorkingCopy>>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum DocumentKind {
    Page,
    Record,
    Region,
    Pattern,
    BlockTemplate,
    Menu,
    Theme,
    Settings,
    Guidelines,
}

impl DocumentKind {
    /// Kinds whose content is a tree of blocks, checked against the block registry.
    pub fn has_blocks(self) -> bool {
        matches!(self, DocumentKind::Page | DocumentKind::Pattern | DocumentKind::Region)
    }
}

pub struct DocumentPolicy;

#[policy]
impl DocumentPolicy {
    pub fn view_any(_user: &User) -> bool {
        true
    }

    pub fn create(user: &User) -> bool {
        user.role != Role::Viewer
    }

    pub fn update(user: &User, _document: &Document) -> bool {
        user.role != Role::Viewer
    }

    pub fn design(user: &User) -> bool {
        user.can_design()
    }
}
