use laravel::prelude::*;

use crate::actions::patterns;
use crate::http::toast;
use crate::models::{DocumentPolicy, User};

/// Adds the starter patterns the site doesn't have yet.
pub async fn store(Authenticated(user): Authenticated<User>) -> laravel::Result<Redirect> {
    user.authorize(DocumentPolicy::design, ()).await?;

    let added = patterns::install_starters(&user).await?;
    match added.len() {
        0 => toast::info("The site already has every starter pattern.")?,
        1 => toast::success("Added 1 starter pattern.")?,
        count => toast::success(format!("Added {count} starter patterns."))?,
    }

    Ok(redirect!(super::patterns::index))
}
