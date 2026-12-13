use laravel::testing::prelude::*;

#[laravel::test]
async fn the_placeholder_home_page_renders(app: Application) {
    app.get("/").await.assert_ok().assert_inertia().component("Home");
}

#[laravel::test]
async fn unknown_pages_render_the_error_page(app: Application) {
    app.get("/no-such-page")
        .await
        .assert_not_found()
        .assert_inertia()
        .component("Error");
}
