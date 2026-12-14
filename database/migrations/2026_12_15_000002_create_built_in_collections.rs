use laravel::db::{self, AnyTransaction};
use serde_json::{Value, json};

/// Posts, Categories and Tags ship with every site: the blog is just collections plus templates.
pub async fn migrate(_tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    for (handle, name, singular_name, icon, route_pattern, schema) in built_in() {
        db::query!(
            "INSERT INTO collections (handle, name, singular_name, icon, route_pattern, schema, source, created_at, updated_at)
             VALUES ({handle}, {name}, {singular_name}, {icon}, {route_pattern}, {schema}, 'core', now(), now())"
        )
        .insert()
        .await?;
    }

    Ok(())
}

fn built_in() -> [(
    &'static str,
    &'static str,
    &'static str,
    &'static str,
    &'static str,
    Value,
); 3] {
    [
        (
            "categories",
            "Categories",
            "Category",
            "folder",
            "/blog/category/{slug}",
            json!({ "fields": [
                { "handle": "description", "label": "Description", "type": "text", "multiline": true, "max_length": 500,
                  "help": "Shown at the top of the category's page." },
            ] }),
        ),
        (
            "tags",
            "Tags",
            "Tag",
            "tag",
            "/blog/tag/{slug}",
            json!({ "fields": [] }),
        ),
        (
            "posts",
            "Posts",
            "Post",
            "newspaper",
            "/blog/{slug}",
            json!({ "fields": [
                { "handle": "excerpt", "label": "Excerpt", "type": "text", "multiline": true, "max_length": 300,
                  "help": "A sentence or two for post listings and link previews." },
                { "handle": "cover", "label": "Cover image", "type": "media" },
                { "handle": "body", "label": "Body", "type": "rich_text", "required": true },
                { "handle": "published_on", "label": "Publish date", "type": "date",
                  "help": "The date readers see. Publishing itself happens separately." },
                { "handle": "categories", "label": "Categories", "type": "relation", "collection": "categories", "multiple": true },
                { "handle": "tags", "label": "Tags", "type": "relation", "collection": "tags", "multiple": true },
                { "handle": "featured", "label": "Featured", "type": "boolean", "help": "Highlight this post in listings." },
            ] }),
        ),
    ]
}
