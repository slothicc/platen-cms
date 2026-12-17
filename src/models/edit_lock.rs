use laravel::model::model;
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::time::Timestamp;

/// One editor's hold on a document. It stays theirs while their editor sends heartbeats.
#[model]
pub struct EditLock {
    pub id: u64,
    pub document_id: Uuid,
    pub user_id: u64,
    pub acquired_at: Timestamp,
    pub heartbeat_at: Timestamp,
}

impl EditLock {
    /// Locks without a heartbeat since this moment are stale: their holder went quiet, such as when a laptop
    /// went to sleep, so the lock may pass to someone else.
    pub fn stale_before() -> Timestamp {
        laravel::now().minus(2.minutes()).timestamp()
    }

    pub fn is_stale(&self) -> bool {
        self.heartbeat_at < Self::stale_before()
    }
}
