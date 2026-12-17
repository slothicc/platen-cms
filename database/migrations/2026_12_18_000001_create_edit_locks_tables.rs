use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("edit_locks", |table| {
            table.id();
            table.foreign_uuid("document_id").constrained().cascade_on_delete();
            table.foreign_id("user_id").constrained().cascade_on_delete();
            table.timestamp("acquired_at").use_current();
            table.timestamp("heartbeat_at").use_current();

            table.unique(["document_id"]);
            table.index("heartbeat_at");
        })
        .await?;

    tx.schema()
        .create("lock_requests", |table| {
            table.id();
            table.foreign_uuid("document_id").constrained().cascade_on_delete();
            // Not a foreign key: requests outlive the lock they asked for, so their answer can still be read...
            table.big_integer("lock_id");
            table.foreign_id("requester_id").references("users").cascade_on_delete();
            table.string("status").default("pending");
            table.string("resolution").nullable();
            table.uuid("workflow_run_id").nullable();
            table.timestamp("created_at").use_current();
            table.timestamp("resolved_at").nullable();

            table.index(["lock_id", "status"]);
        })
        .await
}
