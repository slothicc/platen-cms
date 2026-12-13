use app::models::{Role, User};
use laravel::auth::ResetPasswordEmail;
use laravel::mail;
use laravel::model::create;
use laravel::testing::prelude::*;

#[laravel::test]
async fn admins_can_list_users(app: Application) -> laravel::Result<()> {
    let admin = User::factory().admin().create().await?;
    User::factory().count(2).create().await?;

    app.get("/admin/users")
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_inertia()
        .component("users/Index")
        .has_count("users", 3)
        .each("users", |user| user.missing("password").missing("remember_token").etc());

    Ok(())
}

#[laravel::test]
async fn only_admins_can_manage_users(app: Application) -> laravel::Result<()> {
    let editor = User::factory().role(Role::Editor).create().await?;
    let other = User::factory().create().await?;

    app.get("/admin/users").acting_as(&editor).await.assert_forbidden();
    app.get("/admin/users/create")
        .acting_as(&editor)
        .await
        .assert_forbidden();
    app.get(format!("/admin/users/{}/edit", other.id))
        .acting_as(&editor)
        .await
        .assert_forbidden();
    app.post("/admin/users")
        .acting_as(&editor)
        .form([("name", "Mallory"), ("email", "mallory@example.com"), ("role", "admin")])
        .await
        .assert_forbidden();
    app.delete(format!("/admin/users/{}", other.id))
        .acting_as(&editor)
        .await
        .assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn admins_can_invite_users(app: Application) -> laravel::Result<()> {
    let mail = mail::fake();
    let admin = User::factory().admin().create().await?;

    app.post("/admin/users")
        .acting_as(&admin)
        .form([
            ("name", "Alex Rivera"),
            ("email", "Alex@Example.com"),
            ("role", "author"),
        ])
        .await
        .assert_redirect_to("/admin/users");

    let alex = User::query()
        .filter(User::email.eq("alex@example.com"))
        .first()
        .await?
        .expect("the invited user exists");

    assert_eq!(alex.role, Role::Author);
    mail.assert_queued_where::<ResetPasswordEmail>(|email| email.has_to("alex@example.com"));

    Ok(())
}

#[laravel::test]
async fn invites_need_a_unique_email_and_a_known_role(app: Application) -> laravel::Result<()> {
    let admin = User::factory().admin().create().await?;

    app.post("/admin/users")
        .acting_as(&admin)
        .form([
            ("name", "Copycat"),
            ("email", admin.email.as_str()),
            ("role", "overlord"),
        ])
        .await
        .assert_invalid(&["email", "role"]);

    Ok(())
}

#[laravel::test]
async fn admins_can_update_users(app: Application) -> laravel::Result<()> {
    let admin = User::factory().admin().create().await?;
    let user = User::factory().role(Role::Viewer).create().await?;

    app.put(format!("/admin/users/{}", user.id))
        .acting_as(&admin)
        .form([("name", "Renamed"), ("email", user.email.as_str()), ("role", "editor")])
        .await
        .assert_redirect_to("/admin/users");

    let user = User::find(user.id).await?.expect("the user still exists");

    assert_eq!(user.name, "Renamed");
    assert_eq!(user.role, Role::Editor);

    Ok(())
}

#[laravel::test]
async fn admins_cannot_change_their_own_role(app: Application) -> laravel::Result<()> {
    let admin = User::factory().admin().create().await?;

    app.get(format!("/admin/users/{}/edit", admin.id))
        .acting_as(&admin)
        .await
        .assert_inertia()
        .equals("can.changeRole", false)
        .equals("can.delete", false);

    app.put(format!("/admin/users/{}", admin.id))
        .acting_as(&admin)
        .form([
            ("name", admin.name.as_str()),
            ("email", admin.email.as_str()),
            ("role", "viewer"),
        ])
        .await
        .assert_forbidden();

    app.put(format!("/admin/users/{}", admin.id))
        .acting_as(&admin)
        .form([("name", "New Name"), ("email", admin.email.as_str()), ("role", "admin")])
        .await
        .assert_redirect();

    let admin = User::find(admin.id).await?.expect("the admin still exists");

    assert_eq!(admin.role, Role::Admin);
    assert_eq!(admin.name, "New Name");

    Ok(())
}

#[laravel::test]
async fn admins_can_remove_other_users_but_not_themselves(app: Application) -> laravel::Result<()> {
    let admin = User::factory().admin().create().await?;
    let user = create!(User::factory() { name: "Leaving Soon" }).await?;

    app.delete(format!("/admin/users/{}", admin.id))
        .acting_as(&admin)
        .await
        .assert_forbidden();

    app.delete(format!("/admin/users/{}", user.id))
        .acting_as(&admin)
        .await
        .assert_redirect_to("/admin/users");

    assert!(User::find(user.id).await?.is_none());
    assert!(User::find(admin.id).await?.is_some());

    Ok(())
}

#[laravel::test]
async fn the_navigation_only_offers_users_to_admins(app: Application) -> laravel::Result<()> {
    let admin = User::factory().admin().create().await?;
    let author = User::factory().role(Role::Author).create().await?;

    app.get("/admin")
        .acting_as(&admin)
        .await
        .assert_inertia()
        .equals("auth.can.manageUsers", true);

    app.get("/admin")
        .acting_as(&author)
        .await
        .assert_inertia()
        .equals("auth.can.manageUsers", false)
        .equals("auth.user.role", "author");

    Ok(())
}
