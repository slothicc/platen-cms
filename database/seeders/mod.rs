use laravel::db::seeder;
use laravel::model::create;

use crate::models::{Role, User};

#[seeder(default, without_events)]
pub async fn database() -> laravel::Result<()> {
    create!(User::factory().admin() {
        name: "Test User",
        email: "test@example.com",
    })
    .await?;

    for role in [Role::Editor, Role::Author, Role::Viewer] {
        User::factory().role(role).create().await?;
    }

    Ok(())
}
