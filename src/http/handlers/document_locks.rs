use laravel::prelude::*;

use crate::actions::locking;
use crate::models::{Document, User};

/// Lets go of the document when its editor closes. Sent as the page unloads, so it answers with nothing.
pub async fn destroy(Authenticated(user): Authenticated<User>, document: Document) -> laravel::Result<StatusCode> {
    locking::release(&document, &user).await?;

    Ok(StatusCode::NO_CONTENT)
}
