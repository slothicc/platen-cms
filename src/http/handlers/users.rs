use laravel::auth::Passwords;
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::str;

use crate::http::toast;
use crate::models::{Role, User, UserPolicy};

#[laravel::input(fills = User)]
#[validate(authorize(UserPolicy::create))]
pub struct NewUser {
    #[validate(required, max_length(255))]
    name: String,
    #[transform(lowercase)]
    #[validate(required, email, max_length(255), unique(User::email))]
    email: String,
    role: Role,
}

#[laravel::input(fills = User)]
#[validate(authorize(UserPolicy::update, route("user")))]
pub struct EditUser {
    #[validate(required, max_length(255))]
    name: String,
    #[transform(lowercase)]
    #[validate(required, email, max_length(255), unique(User::email, ignore = route("user")))]
    email: String,
    role: Role,
}

pub async fn index(Authenticated(admin): Authenticated<User>) -> laravel::Result<Page> {
    admin.authorize(UserPolicy::view_any, ()).await?;

    let users = User::query().order_by(User::name).order_by(User::id).get().await?;

    Ok(inertia::render("users/Index", props! { users }))
}

pub async fn create(Authenticated(admin): Authenticated<User>) -> laravel::Result<Page> {
    admin.authorize(UserPolicy::create, ()).await?;

    Ok(inertia::render("users/Create", props! {}))
}

/// New users choose their own password from the emailed link, so the stored one is never shared.
pub async fn store(passwords: Passwords<User>, Valid(input): Valid<NewUser>) -> laravel::Result<Redirect> {
    let user = create!(User {
        password: str::random(64),
        ..input
    })
    .await?;

    passwords.send_reset_link(&user.email).await?;

    toast::success(format!("Invitation sent to {}.", user.email))?;

    Ok(redirect!(index))
}

pub async fn edit(Authenticated(admin): Authenticated<User>, user: User) -> laravel::Result<Page> {
    admin.authorize(UserPolicy::update, &user).await?;

    let can = serde_json::json!({
        "changeRole": admin.can(UserPolicy::change_role, &user).await?,
        "delete": admin.can(UserPolicy::delete, &user).await?,
    });

    Ok(inertia::render("users/Edit", props! { user, can }))
}

pub async fn update(
    Authenticated(admin): Authenticated<User>,
    mut user: User,
    Valid(input): Valid<EditUser>,
) -> laravel::Result<Redirect> {
    if input.role != user.role {
        admin.authorize(UserPolicy::change_role, &user).await?;
    }

    update!(user { ..input }).await?;

    toast::success(format!("{} has been updated.", user.name))?;

    Ok(redirect!(index))
}

pub async fn destroy(Authenticated(admin): Authenticated<User>, user: User) -> laravel::Result<Redirect> {
    admin.authorize(UserPolicy::delete, &user).await?;

    let name = user.name.clone();
    user.delete().await?;

    toast::success(format!("{name} has been removed."))?;

    Ok(redirect!(index))
}
