use app::models::{Document, Revision, User};
use app::seeders;
use laravel::testing::prelude::*;

#[laravel::test]
async fn the_database_seeder_builds_a_working_site(app: Application) -> laravel::Result<()> {
    app.seed(seeders::database).await;

    assert_eq!(User::query().count().await?, 4);
    assert_eq!(Document::query().count().await?, 1);
    assert_eq!(Revision::query().count().await?, 3);

    Ok(())
}
