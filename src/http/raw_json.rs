use laravel::prelude::*;
use serde::de::DeserializeOwned;

/// Reads a JSON body exactly as the client sent it. Document content must bypass the input middleware,
/// which trims every string and would eat the spaces around formatted words in rich text.
pub fn parse<T: DeserializeOwned>(request: &Request) -> laravel::Result<T> {
    let body = request.content().or_abort(400)?;

    serde_json::from_slice(body)
        .map_err(|error| laravel::abort_with(422, format!("The request body isn't valid: {error}")))
}
