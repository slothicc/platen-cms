use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("media", |table| {
            table.id();
            table.string("disk");
            table.string("path");
            table.string("filename");
            table.string("mime_type");
            table.big_integer("size");
            table.integer("width").nullable();
            table.integer("height").nullable();
            table.text("alt").nullable();
            table.text("caption").nullable();
            table.jsonb("focal_point").nullable();
            table.jsonb("variants").default("[]");
            table.string("uploaded_by_type");
            table.big_integer("uploaded_by_id").nullable();
            table.timestamps();

            table.index(["created_at"]);
        })
        .await
}
