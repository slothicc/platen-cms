use laravel::inertia::{self, Props, props};
use laravel::prelude::*;
use serde_json::json;

use crate::models::{DocumentPolicy, User, UserPolicy};

pub struct HandleInertiaRequests;

impl inertia::Middleware for HandleInertiaRequests {
    async fn share(&self, request: &Request) -> laravel::Result<Props> {
        let user: Option<User> = request.user().await?;

        let auth = json!({
            "user": user.map(|user| json!({
                "id": user.id,
                "name": user.name,
                "email": user.email,
                "role": user.role,
            })),
            "can": {
                "manageUsers": request.can(UserPolicy::view_any, ()).await?,
                "viewPages": request.can(DocumentPolicy::view_any, ()).await?,
                "createPages": request.can(DocumentPolicy::create, ()).await?,
            },
        });

        Ok(props! {
            name => laravel::config().app.name.clone(),
            status => request.session().ok().and_then(|session| session.get::<String>("status")),
            auth => auth,
        })
    }

    fn error_page(&self) -> Option<&str> {
        Some("Error")
    }

    fn configure(&self, config: inertia::Config) -> inertia::Config {
        config.encrypt_history(true)
    }
}
