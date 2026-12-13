use laravel::console::{Console, command};
use laravel::model::create;

use crate::models::{Role, User};

/// Create a user who can sign in to the Platen admin, such as the first administrator.
#[command("user:create")]
pub async fn create_user(console: &mut Console) -> laravel::Result<u8> {
    let name = console.ask("Name").required(true).await?;
    let email = console
        .ask("Email address")
        .required(true)
        .validate(|email: &String| match email.contains('@') {
            true => Ok(()),
            false => Err("Enter an email address."),
        })
        .await?
        .to_lowercase();
    let password = console
        .password("Password")
        .required(true)
        .validate(|password: &String| match password.chars().count() >= 8 {
            true => Ok(()),
            false => Err("Use at least eight characters."),
        })
        .await?;
    let role = console
        .choice("Role", Role::ALL.map(Role::as_str))
        .default(Role::Admin.as_str())
        .await?;

    if User::query().filter(User::email.eq(&email)).exists().await? {
        console.error(format!("A user with the email {email} already exists."));

        return Ok(1);
    }

    let role = Role::from_name(&role).unwrap_or(Role::Admin);

    create!(User {
        name: &name,
        email: &email,
        password: &password,
        role: role,
        email_verified_at: laravel::now(),
    })
    .await?;

    console.success(format!("{name} can now sign in at /admin as {}.", role.as_str()));

    Ok(0)
}
