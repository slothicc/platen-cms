use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("documents", |table| {
            table.uuid("id").primary();
            table.string("kind");
            table.string("slug").nullable();
            table.string("title");
            table.big_integer("draft_revision_id").nullable();
            table.big_integer("published_revision_id").nullable();
            table.foreign_id("created_by").nullable().references("users").null_on_delete();
            table.timestamps();

            table.unique(["kind", "slug"]);
            table.index(["kind", "updated_at"]);
        })
        .await?;

    tx.schema()
        .create("revisions", |table| {
            table.id();
            table.foreign_uuid("document_id").constrained().cascade_on_delete();
            table.integer("number");
            table.jsonb("content");
            table.integer("schema_version");
            table.string("author_type");
            table.big_integer("author_id");
            table.text("message").nullable();
            table.timestamp("created_at").use_current();

            table.unique(["document_id", "number"]);
        })
        .await?;

    // Added after `revisions` exists, because the two tables point at each other.
    tx.schema()
        .alter("documents", |table| {
            table.foreign(["draft_revision_id"]).references("revisions", ["id"]);
            table.foreign(["published_revision_id"]).references("revisions", ["id"]);
        })
        .await?;

    tx.schema()
        .create("working_copies", |table| {
            table.foreign_uuid("document_id").primary().constrained().cascade_on_delete();
            table.foreign_id("user_id").constrained().cascade_on_delete();
            table.foreign_id("base_revision_id").references("revisions");
            table.jsonb("content");
            table.timestamp("updated_at").use_current();
        })
        .await
}
