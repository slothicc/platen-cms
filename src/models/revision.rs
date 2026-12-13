use laravel::model::{BelongsTo, model};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

use crate::models::Document;

/// An immutable snapshot of a document's content. History is only ever appended to.
#[model]
pub struct Revision {
    pub id: u64,
    pub document_id: Uuid,
    pub number: i32,
    pub content: serde_json::Value,
    pub schema_version: i32,
    pub author_type: AuthorType,
    pub author_id: u64,
    pub message: Option<String>,
    #[default]
    pub created_at: Timestamp,

    #[belongs_to]
    pub document: BelongsTo<Document>,
}

/// Who wrote a revision: `author_id` points at `users` or, for agents, at their API token.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum AuthorType {
    User,
    Agent,
}
