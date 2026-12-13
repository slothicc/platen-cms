use app::models::User;
use laravel::testing::prelude::*;

#[laravel::test]
async fn users_can_update_their_details(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;

    app.put("/admin/profile")
        .acting_as(&user)
        .form([("name", "Sam Carter"), ("email", "SAM@example.com")])
        .await
        .assert_redirect_to("/admin/profile");

    let user = User::find(user.id).await?.expect("the user still exists");

    assert_eq!(user.name, "Sam Carter");
    assert_eq!(user.email, "sam@example.com");

    Ok(())
}

#[laravel::test]
async fn the_profile_cannot_change_a_role(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;

    app.put("/admin/profile")
        .acting_as(&user)
        .form([
            ("name", user.name.as_str()),
            ("email", user.email.as_str()),
            ("role", "admin"),
        ])
        .await
        .assert_redirect();

    let reloaded = User::find(user.id).await?.expect("the user still exists");

    assert_eq!(reloaded.role, user.role);

    Ok(())
}

#[laravel::test]
async fn changing_a_password_needs_the_current_one(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;

    app.put("/admin/profile/password")
        .acting_as(&user)
        .form([
            ("current_password", "wrong"),
            ("password", "a-new-password"),
            ("password_confirmation", "a-new-password"),
        ])
        .await
        .assert_invalid(&["current_password"]);

    app.put("/admin/profile/password")
        .acting_as(&user)
        .form([
            ("current_password", "password"),
            ("password", "a-new-password"),
            ("password_confirmation", "a-new-password"),
        ])
        .await
        .assert_redirect_to("/admin/profile");

    app.post("/admin/login")
        .form([("email", user.email.as_str()), ("password", "a-new-password")])
        .await
        .assert_authenticated_as(&user);

    Ok(())
}
