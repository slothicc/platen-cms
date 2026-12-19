use laravel::db::{self, AnyTransaction};
use serde_json::json;

/// Themes gain effect presets. Saved themes and unsaved working copies start with the same ones a new site does.
pub async fn migrate(_tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    let effects = json!({
        "fade-in": { "trigger": "in-view", "from": { "opacity": 0 }, "duration": "slow", "easing": "out" },
        "reveal-up": {
            "trigger": "in-view",
            "from": { "opacity": 0, "translateY": "2rem" },
            "duration": "slow",
            "easing": "out"
        },
        "scale-in": {
            "trigger": "in-view",
            "from": { "opacity": 0, "scale": 0.92 },
            "duration": "slow",
            "easing": "out"
        },
        "hover-lift": {
            "trigger": "hover",
            "to": { "translateY": "-4px", "shadow": "float" },
            "duration": "fast",
            "easing": "out"
        },
        "parallax-slow": {
            "trigger": "scroll",
            "from": { "translateY": "-10%" },
            "to": { "translateY": "10%" }
        }
    });

    db::query!(
        "UPDATE revisions
         SET content = jsonb_set(jsonb_set(content, ARRAY['effects'], {effects}), ARRAY['schema_version'], to_jsonb(3)),
             schema_version = 3
         WHERE schema_version = 2
           AND document_id IN (SELECT id FROM documents WHERE kind = 'theme')"
    )
    .statement()
    .await?;

    db::query!(
        "UPDATE working_copies
         SET content = jsonb_set(content, ARRAY['effects'], {effects})
         WHERE content->'effects' IS NULL
           AND document_id IN (SELECT id FROM documents WHERE kind = 'theme')"
    )
    .statement()
    .await?;

    Ok(())
}
