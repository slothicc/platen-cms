use laravel::prelude::*;
use serde::Deserialize;
use serde_json::{Value, json};

use crate::actions::locking::{self, Answer};
use crate::http::raw_json;
use crate::models::{Document, DocumentPolicy, LockRequest, Resolution, User};

#[derive(Deserialize)]
#[serde(tag = "answer", rename_all = "snake_case")]
pub enum Reply {
    Accept { resolution: Resolution },
    Deny,
}

/// Asks the document's editor to hand it over. The requester hears back through the heartbeat.
pub async fn store(Authenticated(user): Authenticated<User>, document: Document) -> laravel::Result<Json<Value>> {
    user.authorize(DocumentPolicy::update, &document).await?;

    let request = locking::request(&document, &user).await?;

    Ok(Json(json!({ "id": request.id, "status": request.status })))
}

/// The editor's answer: hand the document over, keeping or discarding their unsaved changes, or decline.
pub async fn update(
    Authenticated(user): Authenticated<User>,
    lock_request: LockRequest,
    request: Request,
) -> laravel::Result<Json<Value>> {
    let answer = match raw_json::parse(&request)? {
        Reply::Accept { resolution } => Answer::Accept(resolution),
        Reply::Deny => Answer::Deny,
    };

    locking::answer(&lock_request, &user, answer).await?;

    Ok(Json(json!({ "answered": true })))
}
