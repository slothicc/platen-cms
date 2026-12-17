use laravel::db::{self, AnyTransaction};
use serde_json::json;

/// Pages get custom fields the way other collections do. This collection holds their schema; the pages
/// themselves stay documents of their own kind. A site that already made a `pages` collection keeps its
/// fields, and that collection becomes the built-in one.
pub async fn migrate(_tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    let schema = json!({ "fields": [] });

    db::query!(
        "INSERT INTO collections (handle, name, singular_name, icon, schema, source, created_at, updated_at)
         VALUES ('pages', 'Pages', 'Page', 'file-text', {schema}, 'core', now(), now())
         ON CONFLICT (handle) DO UPDATE SET source = 'core', route_pattern = NULL, updated_at = now()"
    )
    .statement()
    .await?;

    Ok(())
}
