use laravel::prelude::*;
use laravel::str::Uuid;
use serde::Deserialize;
use serde_json::{Value, json};

use crate::actions::locking;
use crate::http::{lock_json, raw_json};
use crate::models::{LockRequest, User};

#[derive(Deserialize)]
pub struct Heartbeat {
    /// The document this tab is editing, whose lock it keeps alive.
    #[serde(default)]
    editing: Option<Uuid>,
    /// Documents on screen, to say who is editing them.
    #[serde(default)]
    watching: Vec<Uuid>,
    /// Requests this tab sent and is waiting to hear back on.
    #[serde(default)]
    requests: Vec<u64>,
}

/// The admin's pulse, sent every few seconds: it keeps the editor's lock alive and answers with what
/// changed around them, such as someone asking for their document.
pub async fn store(Authenticated(user): Authenticated<User>, request: Request) -> laravel::Result<Json<Value>> {
    let mut beat: Heartbeat = raw_json::parse(&request)?;
    beat.watching.truncate(500);
    beat.requests.truncate(50);

    let lock = match beat.editing {
        Some(document) => json!({ "mine": locking::heartbeat(document, &user).await? }),
        None => Value::Null,
    };

    let requests: Vec<_> = LockRequest::query()
        .filter(LockRequest::id.is_in(&beat.requests) & LockRequest::requester_id.eq(user.id))
        .get()
        .await?
        .into_iter()
        .map(|request| json!({ "id": request.id, "status": request.status }))
        .collect();

    Ok(Json(json!({
        "lock": lock,
        "editors": lock_json::editors(&beat.watching).await?,
        "incoming": locking::incoming(&user).await?,
        "requests": requests,
    })))
}
