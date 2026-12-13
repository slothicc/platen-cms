use laravel::inertia::{self, Page, props};

/// Stands in for the public site until the first release is published...
pub async fn show() -> Page {
    inertia::render("Home", props! {})
}
