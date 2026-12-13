use laravel::inertia::{self, Page, props};

use crate::models::{Role, User};

#[laravel::auth::page(home)]
pub async fn show() -> laravel::Result<Page> {
    let team_size = User::query().count().await?;
    let admins = User::query().filter(User::role.eq(Role::Admin)).count().await?;
    let newest_members = User::query().latest(User::created_at).limit(5).get().await?;

    Ok(inertia::render(
        "Dashboard",
        props! {
            stats => serde_json::json!({ "teamSize": team_size, "admins": admins }),
            newestMembers => newest_members,
        },
    ))
}
