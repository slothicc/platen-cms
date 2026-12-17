use laravel::str::Uuid;
use serde_json::{Value, json};

use crate::actions::locking::{self, Locked};
use crate::models::{Document, LockRequest, LockRequestStatus, User};

/// Opens a document's editor for `user`: they get its lock, or learn who has it and whether they're
/// already waiting for an answer from them.
pub async fn open(document: &Document, user: &User) -> laravel::Result<Value> {
    let error = match locking::acquire(document, user).await {
        Ok(_) => return Ok(json!({ "mine": true, "holder": null, "request": null })),
        Err(error) => error,
    };
    let Some(locked) = error.downcast_ref::<Locked>() else {
        return Err(error);
    };

    let request = LockRequest::query()
        .filter(
            LockRequest::lock_id.eq(locked.lock_id)
                & LockRequest::requester_id.eq(user.id)
                & LockRequest::status.eq(LockRequestStatus::Pending),
        )
        .first()
        .await?
        .map(|request| json!({ "id": request.id, "status": request.status }));

    Ok(json!({ "mine": false, "holder": locked.holder, "request": request }))
}

/// Who is editing each of `documents`, keyed by document id.
pub async fn editors(documents: &[Uuid]) -> laravel::Result<Value> {
    Ok(locking::holders(documents)
        .await?
        .into_iter()
        .map(|holder| {
            (
                holder.document_id.to_string(),
                json!({ "id": holder.user_id, "name": holder.name }),
            )
        })
        .collect::<serde_json::Map<_, _>>()
        .into())
}
