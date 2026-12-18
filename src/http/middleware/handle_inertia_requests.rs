use laravel::inertia::{self, Props, props};
use laravel::prelude::*;
use serde_json::json;

use crate::models::{Collection, CollectionPolicy, DocumentPolicy, MediaPolicy, User, UserPolicy};

pub struct HandleInertiaRequests;

impl inertia::Middleware for HandleInertiaRequests {
    async fn share(&self, request: &Request) -> laravel::Result<Props> {
        let user: Option<User> = request.user().await?;

        // Every collection gets its own entry in the admin's navigation. Named apart from the `collections` some
        // pages send, which would otherwise replace it...
        let nav_collections = match user {
            Some(_) => Collection::query()
                .order_by(Collection::name)
                .get()
                .await?
                .into_iter()
                .map(|collection| json!({ "handle": collection.handle, "name": collection.name, "icon": collection.icon }))
                .collect(),
            None => Vec::new(),
        };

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
                "design": request.can(DocumentPolicy::design, ()).await?,
                "createPages": request.can(DocumentPolicy::create, ()).await?,
                "manageCollections": request.can(CollectionPolicy::manage, ()).await?,
                "viewMedia": request.can(MediaPolicy::view_any, ()).await?,
                "uploadMedia": request.can(MediaPolicy::create, ()).await?,
            },
        });

        Ok(props! {
            name => laravel::config().app.name.clone(),
            status => request.session().ok().and_then(|session| session.get::<String>("status")),
            auth => auth,
            navCollections => nav_collections,
        })
    }

    fn error_page(&self) -> Option<&str> {
        Some("Error")
    }

    fn configure(&self, config: inertia::Config) -> inertia::Config {
        config.encrypt_history(true)
    }
}
