use laravel::auth::{Authenticate, RedirectIfAuthenticated};
use laravel::http::middleware::{LimitUploads, PreventRequestForgery};
use laravel::prelude::*;
use laravel::routing::{Action, resource};

use crate::http::handlers::{
    collection_records, collections, dashboard, document_locks, heartbeats, home, lock_requests, media, media_search,
    new_passwords, page_revisions, page_working_copies, pages, password_reset_links, pattern_starters, patterns,
    profile, profile_password, record_working_copies, sessions, theme_working_copies, themes, users,
};

pub fn routes(route: &mut Router) {
    route.get("/", home::show);

    // Every CMS screen lives under /admin so the published site owns all other paths...
    route.prefix("/admin").group(|route| {
        route.middleware(RedirectIfAuthenticated).group(|route| {
            route.get("/login", sessions::create);
            route.post("/login", sessions::store);
            route.get("/forgot-password", password_reset_links::create);
            route.post("/forgot-password", password_reset_links::store);
            route.get("/reset-password/{token}", new_passwords::create);
            route.post("/reset-password", new_passwords::store);
        });

        route.middleware(Authenticate).group(|route| {
            route.get("/", dashboard::show);
            route.post("/logout", sessions::destroy);

            route.get("/pages", pages::index);
            route.get("/pages/create", pages::create);
            route.post("/pages", pages::store);
            route.get("/pages/{document}", pages::show);
            route.put("/pages/{document}", pages::update);
            route.get("/pages/{document}/edit", pages::edit);
            route.put("/pages/{document}/working-copy", page_working_copies::update);
            route.post("/pages/{document}/revisions", page_revisions::store);
            route
                .get("/pages/{document}/revisions/{revision}", page_revisions::show)
                .scope_bindings();

            route.get("/patterns", patterns::index);
            route.get("/patterns/create", patterns::create);
            route.post("/patterns", patterns::store);
            route.post("/patterns/starters", pattern_starters::store);
            route.put("/patterns/{document}", patterns::update);
            route.delete("/patterns/{document}", patterns::destroy);
            route.get("/patterns/{document}/edit", patterns::edit);
            route.put("/patterns/{document}/working-copy", page_working_copies::update);
            route.post("/patterns/{document}/revisions", page_revisions::store);

            resource!(collections).except([Action::Show]);
            route.scope_bindings().group(|route| {
                route.get("/collections/{collection}/records", collection_records::index);
                route.get("/collections/{collection}/records/create", collection_records::create);
                route.post("/collections/{collection}/records", collection_records::store);
                route.get(
                    "/collections/{collection}/records/{document}/edit",
                    collection_records::edit,
                );
                route.put(
                    "/collections/{collection}/records/{document}",
                    collection_records::update,
                );
                route.put(
                    "/collections/{collection}/records/{document}/working-copy",
                    record_working_copies::update,
                );
            });

            route.get("/theme", themes::edit);
            route.put("/theme", themes::update);
            route.put("/theme/working-copy", theme_working_copies::update);

            route.post("/heartbeat", heartbeats::store);
            route.delete("/documents/{document}/lock", document_locks::destroy);
            route.post("/documents/{document}/lock-requests", lock_requests::store);
            route.put("/lock-requests/{lock_request}", lock_requests::update);
            route.get("/media", media::index);
            route.get("/media/search", media_search::index);
            // Uploads may be up to 50 MB, above the default limit for a form...
            route
                .post("/media", media::store)
                .middleware(LimitUploads::megabytes(52));
            route.put("/media/{media}", media::update);
            route.delete("/media/{media}", media::destroy);

            resource!(users).except([Action::Show]);
            route.get("/profile", profile::edit);
            route.put("/profile", profile::update);
            route.put("/profile/password", profile_password::update);
        });
    });

    route
        .fallback(async || laravel::abort(404))
        .without_middleware::<PreventRequestForgery>();
}
