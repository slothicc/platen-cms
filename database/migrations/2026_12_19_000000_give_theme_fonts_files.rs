use laravel::db::{self, AnyTransaction};

/// Fonts were font stacks as text. They are now objects that can also name an uploaded font file, so
/// every saved theme and unsaved working copy is rewritten, keeping each stack.
pub async fn migrate(_tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    db::query!(
        "UPDATE revisions
         SET content = jsonb_set(
                 jsonb_set(
                     content,
                     ARRAY['fonts'],
                     (SELECT jsonb_object_agg(
                         font.key,
                         CASE WHEN jsonb_typeof(font.value) = 'string'
                              THEN jsonb_build_object('stack', font.value, 'family', NULL::text, 'source', NULL::int, 'weight', NULL::text)
                              ELSE font.value END)
                      FROM jsonb_each(content->'fonts') AS font)
                 ),
                 ARRAY['schema_version'],
                 to_jsonb(2)
             ),
             schema_version = 2
         WHERE schema_version = 1
           AND jsonb_typeof(content->'fonts') = 'object'
           AND document_id IN (SELECT id FROM documents WHERE kind = 'theme')"
    )
    .statement()
    .await?;

    db::query!(
        "UPDATE working_copies
         SET content = jsonb_set(
             content,
             ARRAY['fonts'],
             (SELECT jsonb_object_agg(
                 font.key,
                 CASE WHEN jsonb_typeof(font.value) = 'string'
                      THEN jsonb_build_object('stack', font.value, 'family', NULL::text, 'source', NULL::int, 'weight', NULL::text)
                      ELSE font.value END)
              FROM jsonb_each(content->'fonts') AS font)
         )
         WHERE jsonb_typeof(content->'fonts') = 'object'
           AND document_id IN (SELECT id FROM documents WHERE kind = 'theme')"
    )
    .statement()
    .await?;

    Ok(())
}
