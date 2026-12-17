use laravel::db::{self, col};
use laravel::errors::Status;
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::time::Timestamp;
use laravel::workflow;
use serde::Serialize;

use crate::actions::content::{self, LayoutLocked, StaleRevision};
use crate::blocks::InvalidContent;
use crate::models::{Document, EditLock, LockRequest, LockRequestStatus, Resolution, User, WorkingCopy};
use crate::workflows::{LockTakeover, lock_takeover};

/// Raised when someone else is editing the document.
#[derive(Debug, thiserror::Error, Status)]
#[error("{} is editing this right now.", holder.name)]
#[status(423)]
pub struct Locked {
    pub holder: Editor,
    pub lock_id: u64,
}

/// Raised when asking for a document nobody else is editing: it can simply be opened.
#[derive(Debug, thiserror::Error, Status)]
#[error("No one else is editing this now.")]
#[status(409)]
pub struct NotLocked;

/// Raised when answering a request that was already answered, expired, or outlived its lock.
#[derive(Debug, thiserror::Error, Status)]
#[error("This request has already been answered.")]
#[status(409)]
pub struct RequestClosed;

#[derive(Clone, Debug, Serialize)]
pub struct Editor {
    pub id: u64,
    pub name: String,
}

impl From<&User> for Editor {
    fn from(user: &User) -> Self {
        Editor {
            id: user.id,
            name: user.name.clone(),
        }
    }
}

/// How an editor answered a request for their document.
#[derive(Clone, Copy, Debug)]
pub enum Answer {
    Accept(Resolution),
    Deny,
}

/// Gives `user` the document's lock, or renews it if it's already theirs. A lock whose holder went quiet
/// passes on, with their unsaved changes saved as a version first.
pub async fn acquire(document: &Document, user: &User) -> laravel::Result<EditLock> {
    db::transaction(async |_| {
        hold(document.id).await?;

        match current(document.id).await? {
            Some(mut lock) if lock.user_id == user.id => {
                update!(lock {
                    heartbeat_at: laravel::now()
                })
                .await?;
                Ok(lock)
            }
            Some(lock) if !lock.is_stale() => Err(Locked {
                holder: Editor::from(&User::find_or_fail(lock.user_id).await?),
                lock_id: lock.id,
            }
            .into()),
            Some(lock) => {
                end(&lock, true).await?;
                take(document.id, user).await
            }
            None => take(document.id, user).await,
        }
    })
    .await
}

/// Keeps the user's lock alive. Returns `false` when the lock is no longer theirs.
pub async fn heartbeat(document_id: Uuid, user: &User) -> laravel::Result<bool> {
    let renewed = update!(EditLock::query().filter(
        EditLock::document_id.eq(document_id) & EditLock::user_id.eq(user.id)
    ) {
        heartbeat_at: laravel::now(),
    })
    .await?;

    Ok(renewed > 0)
}

/// Lets go of the document when its editor leaves. Their unsaved changes stay in the working copy for
/// whoever opens it next.
pub async fn release(document: &Document, user: &User) -> laravel::Result<()> {
    db::transaction(async |_| {
        hold(document.id).await?;

        match current(document.id).await? {
            Some(lock) if lock.user_id == user.id => end(&lock, false).await,
            _ => Ok(()),
        }
    })
    .await
}

/// Asks the document's editor to hand it over. Asking again while the first request waits returns it.
pub async fn request(document: &Document, requester: &User) -> laravel::Result<LockRequest> {
    let lock = match EditLock::first_where(EditLock::document_id.eq(document.id)).await? {
        Some(lock) if lock.user_id != requester.id && !lock.is_stale() => lock,
        _ => return Err(NotLocked.into()),
    };

    let waiting = LockRequest::first_where(
        LockRequest::lock_id.eq(lock.id)
            & LockRequest::requester_id.eq(requester.id)
            & LockRequest::status.eq(LockRequestStatus::Pending),
    )
    .await?;
    if let Some(waiting) = waiting {
        return Ok(waiting);
    }

    let mut request = create!(LockRequest {
        document_id: document.id,
        lock_id: lock.id,
        requester_id: requester.id,
        ..
    })
    .await?;

    let run = LockTakeover { request_id: request.id }
        .start()
        .claim(lock_takeover::answered(request.id))
        .await?;
    update!(request {
        workflow_run_id: Some(run)
    })
    .await?;

    Ok(request)
}

/// The editor's answer. Accepting hands the lock straight to the requester, after keeping the editor's
/// unsaved changes as a version or throwing them away.
pub async fn answer(request: &LockRequest, holder: &User, answer: Answer) -> laravel::Result<()> {
    db::transaction(async |_| {
        hold(request.document_id).await?;

        let lock = EditLock::query()
            .filter(EditLock::id.eq(request.lock_id))
            .lock_for_update()
            .first()
            .await?
            .ok_or(RequestClosed)?;
        laravel::abort_unless(lock.user_id == holder.id, 403)?;

        let (status, resolution) = match answer {
            Answer::Accept(resolution) => (LockRequestStatus::Accepted, Some(resolution)),
            Answer::Deny => (LockRequestStatus::Denied, None),
        };
        let answered = update!(LockRequest::query().filter(
            LockRequest::id.eq(request.id) & LockRequest::status.eq(LockRequestStatus::Pending)
        ) {
            status: status,
            resolution: resolution,
            resolved_at: Some(laravel::now().timestamp()),
        })
        .await?;
        if answered == 0 {
            return Err(RequestClosed.into());
        }

        if let Answer::Accept(resolution) = answer {
            let requester = User::find_or_fail(request.requester_id).await?;

            match resolution {
                Resolution::Keep => {
                    let message = format!("Kept when handing over to {}", requester.name);
                    keep_changes(lock.document_id, holder.id, message).await?;
                }
                Resolution::Discard => {
                    WorkingCopy::query()
                        .filter(WorkingCopy::document_id.eq(lock.document_id) & WorkingCopy::user_id.eq(holder.id))
                        .delete()
                        .await?;
                }
            }

            end(&lock, false).await?;
            take(lock.document_id, &requester).await?;
        }

        Ok(())
    })
    .await?;

    workflow::resume(lock_takeover::answered(request.id), ()).await?;

    Ok(())
}

/// Closes a request nobody answered in time. Returns whether it was still waiting.
pub async fn expire(request_id: u64) -> laravel::Result<bool> {
    let expired = update!(LockRequest::query().filter(
        LockRequest::id.eq(request_id) & LockRequest::status.eq(LockRequestStatus::Pending)
    ) {
        status: LockRequestStatus::Expired,
        resolved_at: Some(laravel::now().timestamp()),
    })
    .await?;

    Ok(expired > 0)
}

/// Ends every lock whose holder went quiet, keeping their unsaved changes as a version.
pub async fn sweep() -> laravel::Result<()> {
    let stale = EditLock::query()
        .filter(EditLock::heartbeat_at.lt(EditLock::stale_before()))
        .get()
        .await?;

    for lock in stale {
        db::transaction(async |_| {
            hold(lock.document_id).await?;

            match current(lock.document_id).await? {
                Some(current) if current.id == lock.id && current.is_stale() => end(&current, true).await,
                _ => Ok(()),
            }
        })
        .await?;
    }

    Ok(())
}

#[derive(Debug, Serialize, db::FromRow)]
#[serde(rename_all = "camelCase")]
pub struct Holder {
    pub document_id: Uuid,
    pub user_id: i64,
    pub name: String,
}

/// Who is editing each of `documents`. Holders who went quiet don't count: their lock is about to lapse.
pub async fn holders(documents: &[Uuid]) -> laravel::Result<Vec<Holder>> {
    if documents.is_empty() {
        return Ok(Vec::new());
    }

    db::table("edit_locks as l")
        .join("users as u", col("u.id").eq(col("l.user_id")))
        .filter(col("l.document_id").is_in(documents) & col("l.heartbeat_at").ge(EditLock::stale_before()))
        .select(["l.document_id", "l.user_id", "u.name"])
        .get()
        .await
}

#[derive(Debug, Serialize, db::FromRow)]
#[serde(rename_all = "camelCase")]
pub struct IncomingRequest {
    pub id: i64,
    pub document_id: Uuid,
    pub document_title: String,
    pub requester: String,
    pub created_at: Timestamp,
}

/// Requests waiting for `user` to answer, for the documents they're editing.
pub async fn incoming(user: &User) -> laravel::Result<Vec<IncomingRequest>> {
    db::table("lock_requests as r")
        .join("edit_locks as l", col("l.id").eq(col("r.lock_id")))
        .join("users as u", col("u.id").eq(col("r.requester_id")))
        .join("documents as d", col("d.id").eq(col("r.document_id")))
        .filter(col("l.user_id").eq(user.id) & col("r.status").eq("pending"))
        .select([
            "r.id",
            "r.document_id",
            "d.title as document_title",
            "u.name as requester",
            "r.created_at",
        ])
        .order_by(col("r.id"))
        .get()
        .await
}

/// Locks the document's row until the transaction ends, so its lock changes hands one step at a time.
async fn hold(document_id: Uuid) -> laravel::Result<Document> {
    Document::query()
        .filter(Document::id.eq(document_id))
        .lock_for_update()
        .first()
        .await?
        .or_abort(404)
}

async fn current(document_id: Uuid) -> laravel::Result<Option<EditLock>> {
    EditLock::query()
        .filter(EditLock::document_id.eq(document_id))
        .lock_for_update()
        .first()
        .await
}

async fn take(document_id: Uuid, user: &User) -> laravel::Result<EditLock> {
    create!(EditLock {
        document_id,
        user_id: user.id,
        acquired_at: laravel::now(),
        heartbeat_at: laravel::now(),
        ..
    })
    .await
}

/// Removes a lock and closes the requests still waiting on it. When its holder went quiet, their unsaved
/// changes are saved as a version first, so nothing is lost.
async fn end(lock: &EditLock, quiet: bool) -> laravel::Result<()> {
    if quiet {
        keep_changes(lock.document_id, lock.user_id, "Kept when the editor went quiet".into()).await?;
    }

    update!(LockRequest::query().filter(
        LockRequest::lock_id.eq(lock.id) & LockRequest::status.eq(LockRequestStatus::Pending)
    ) {
        status: LockRequestStatus::Cancelled,
        resolved_at: Some(laravel::now().timestamp()),
    })
    .await?;

    EditLock::query().filter(EditLock::id.eq(lock.id)).delete().await?;

    Ok(())
}

/// Saves an editor's unsaved changes as a version. Changes that can't be saved yet, such as a half-filled
/// required field, stay in the working copy, and whoever edits next carries on from them.
async fn keep_changes(document_id: Uuid, user_id: u64, message: String) -> laravel::Result<()> {
    let copy =
        WorkingCopy::first_where(WorkingCopy::document_id.eq(document_id) & WorkingCopy::user_id.eq(user_id)).await?;
    let Some(copy) = copy else {
        return Ok(());
    };

    let document = Document::find_or_fail(document_id).await?;
    let author = User::find_or_fail(user_id).await?;

    match content::commit(&document, &author, copy.base_revision_id, copy.content, Some(message)).await {
        Err(error) if error.is::<InvalidContent>() || error.is::<StaleRevision>() || error.is::<LayoutLocked>() => {
            Ok(())
        }
        result => result.map(|_| ()),
    }
}
