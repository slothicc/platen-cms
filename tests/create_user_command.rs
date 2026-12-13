use app::models::{Role, User};
use laravel::testing::prelude::*;

#[laravel::test]
async fn it_creates_the_first_administrator(app: Application) -> laravel::Result<()> {
    app.command("user:create")
        .expects_question("Name", "Paula Admin")
        .expects_question("Email address", "Paula@Example.com")
        .expects_password("Password", "a-strong-password")
        .expects_choice("Role", "admin")
        .await
        .assert_successful();

    let user = User::query()
        .filter(User::email.eq("paula@example.com"))
        .first()
        .await?
        .expect("the user was created");

    assert_eq!(user.role, Role::Admin);

    app.post("/admin/login")
        .form([("email", "paula@example.com"), ("password", "a-strong-password")])
        .await
        .assert_authenticated_as(&user);

    Ok(())
}
