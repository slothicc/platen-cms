use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("collections", |table| {
            table.id();
            table.string("handle").unique();
            table.string("name");
            table.string("singular_name");
            table.jsonb("schema");
            table.integer("schema_version").default(1);
            table.string("route_pattern").nullable();
            table.string("source").default("app");
            table.timestamps();
        })
        .await?;

    tx.schema()
        .alter("documents", |table| {
            table
                .foreign_id("collection_id")
                .nullable()
                .references("collections")
                .restrict_on_delete();
            table.drop_unique(["kind", "slug"]);
            table.index(["collection_id", "updated_at"]);
        })
        .await?;

    // Records' slugs are unique within their collection; every other kind's are unique within the kind...
    tx.query("CREATE UNIQUE INDEX documents_kind_slug_unique ON documents (kind, slug) WHERE collection_id IS NULL")
        .statement()
        .await?;
    tx.query("CREATE UNIQUE INDEX documents_collection_slug_unique ON documents (collection_id, slug) WHERE collection_id IS NOT NULL")
        .statement()
        .await?;

    Ok(())
}
