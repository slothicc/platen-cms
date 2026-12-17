use laravel::model::model;
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::time::Timestamp;
use laravel::workflow::RunId;
use serde::{Deserialize, Serialize};

/// Someone asking the current editor of a document to hand it over.
#[model]
pub struct LockRequest {
    pub id: u64,
    pub document_id: Uuid,
    pub lock_id: u64,
    pub requester_id: u64,
    #[default]
    pub status: LockRequestStatus,
    pub resolution: Option<Resolution>,
    pub workflow_run_id: Option<RunId>,
    #[default]
    pub created_at: Timestamp,
    pub resolved_at: Option<Timestamp>,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum LockRequestStatus {
    #[default]
    Pending,
    Accepted,
    Denied,
    /// Nobody answered in time.
    Expired,
    /// The lock ended another way first, such as its holder leaving the editor.
    Cancelled,
}

/// What the editor did with their unsaved changes when they handed a document over.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum Resolution {
    Keep,
    Discard,
}
