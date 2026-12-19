use app::jobs::MakeImageVariants;
use app::models::{AuthorType, FocalPoint, Media, Role, User};
use laravel::http::client::Attachment;
use laravel::testing::prelude::*;
use laravel::{queue, storage};
use serde_json::json;

#[laravel::test]
async fn people_who_write_upload_files_to_the_library(app: Application) -> laravel::Result<()> {
    let disk = storage::fake("public")?;
    let queue = queue::fake();
    let author = User::factory().role(Role::Author).create().await?;

    app.post("/admin/media")
        .acting_as(&author)
        .header("accept", "application/json")
        .attach("file", Attachment::fake_image("Team photo.png", 640, 480))
        .await
        .assert_created()
        .assert_json_path("filename", "Team photo.png")
        .assert_json_path("kind", "image")
        .assert_json_path("width", 640)
        .assert_json_path("height", 480);

    let media = Media::query().first().await?.unwrap();
    assert_eq!(media.mime_type, "image/png");
    assert_eq!(media.uploaded_by_type, AuthorType::User);
    assert_eq!(media.uploaded_by_id, Some(author.id));
    assert!(media.path.starts_with("media/"));
    disk.assert_exists(&media.path).await;
    queue.assert_pushed_where::<MakeImageVariants>(|job| job.media.id == media.id);

    app.post("/admin/media")
        .acting_as(&author)
        .header("accept", "application/json")
        .attach("file", Attachment::from_data(b"%PDF-1.4\n%%EOF\n".to_vec(), "Menu.pdf"))
        .await
        .assert_created()
        .assert_json_path("kind", "document");
    app.post("/admin/media")
        .acting_as(&author)
        .header("accept", "application/json")
        .attach("file", Attachment::from_data(woff2(), "Fraunces.woff2"))
        .await
        .assert_created()
        .assert_json_path("kind", "font");

    queue.assert_pushed_times::<MakeImageVariants>(1);

    Ok(())
}

#[laravel::test]
async fn only_media_files_are_accepted(app: Application) -> laravel::Result<()> {
    storage::fake("public")?;
    let editor = User::factory().role(Role::Editor).create().await?;
    let viewer = User::factory().role(Role::Viewer).create().await?;

    app.post("/admin/media")
        .acting_as(&editor)
        .header("accept", "application/json")
        .attach(
            "file",
            Attachment::from_data(b"<svg onload=\"alert(1)\"/>".to_vec(), "logo.svg"),
        )
        .await
        .assert_invalid(&["file"]);

    app.post("/admin/media")
        .acting_as(&viewer)
        .header("accept", "application/json")
        .attach("file", Attachment::fake_image("photo.png", 10, 10))
        .await
        .assert_forbidden();

    assert_eq!(Media::query().count().await?, 0);

    Ok(())
}

#[laravel::test]
async fn the_library_lists_and_filters_files(app: Application) -> laravel::Result<()> {
    let author = User::factory().role(Role::Author).create().await?;
    let mine = Media::factory()
        .state(|media, _| media.filename("harbour.jpg").alt(Some("Boats at dawn".to_owned())))
        .uploaded_by(&author)
        .create()
        .await?;
    Media::factory()
        .state(|media, _| media.filename("brochure.pdf").mime_type("application/pdf"))
        .create()
        .await?;

    app.get("/admin/media")
        .acting_as(&author)
        .await
        .assert_ok()
        .assert_inertia()
        .component("media/Index")
        .has_count("media.data", 2)
        .equals("can.upload", true);

    app.get("/admin/media?q=boats")
        .acting_as(&author)
        .await
        .assert_inertia()
        .has_count("media.data", 1)
        .equals("media.data.0.id", mine.id)
        .equals("media.data.0.canDelete", true);

    app.get("/admin/media?kind=document")
        .acting_as(&author)
        .await
        .assert_inertia()
        .has_count("media.data", 1)
        .equals("media.data.0.filename", "brochure.pdf")
        .equals("media.data.0.canDelete", false);

    Ok(())
}

#[laravel::test]
async fn alt_text_captions_and_focal_points_are_saved(app: Application) -> laravel::Result<()> {
    let author = User::factory().role(Role::Author).create().await?;
    let viewer = User::factory().role(Role::Viewer).create().await?;
    let media = Media::factory().create().await?;
    let url = format!("/admin/media/{}", media.id);

    app.put(&url)
        .acting_as(&author)
        .json(json!({ "alt": "Boats at dawn", "caption": "", "focal_point": { "x": 0.25, "y": 0.8 } }))
        .await
        .assert_redirect();

    let media = Media::find_or_fail(media.id).await?;
    assert_eq!(media.alt.as_deref(), Some("Boats at dawn"));
    assert_eq!(media.caption, None);
    assert_eq!(media.focal_point, Some(FocalPoint { x: 0.25, y: 0.8 }));

    app.put(&url)
        .acting_as(&author)
        .json(json!({ "focal_point": { "x": 1.5, "y": 0.5 } }))
        .await
        .assert_invalid(&["focal_point.x"]);

    app.put(&url)
        .acting_as(&viewer)
        .json(json!({ "alt": "Nope" }))
        .await
        .assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn files_are_removed_with_their_library_entry(app: Application) -> laravel::Result<()> {
    let disk = storage::fake("public")?;
    let author = User::factory().role(Role::Author).create().await?;
    let editor = User::factory().role(Role::Editor).create().await?;
    let media = Media::factory().create().await?;
    disk.put(&media.path, "jpeg bytes").await?;

    // Authors only remove what they uploaded...
    app.delete(format!("/admin/media/{}", media.id))
        .acting_as(&author)
        .await
        .assert_forbidden();

    app.delete(format!("/admin/media/{}", media.id))
        .acting_as(&editor)
        .await
        .assert_redirect();

    disk.assert_missing(&media.path).await;
    assert!(Media::find(media.id).await?.is_none());

    Ok(())
}

#[laravel::test]
async fn the_picker_searches_and_looks_up_files(app: Application) -> laravel::Result<()> {
    let viewer = User::factory().role(Role::Viewer).create().await?;
    let harbour = Media::factory()
        .state(|media, _| media.filename("harbour.jpg"))
        .create()
        .await?;
    let video = Media::factory()
        .state(|media, _| media.filename("tour.mp4").mime_type("video/mp4"))
        .create()
        .await?;

    app.get("/admin/media/search?kind=video")
        .acting_as(&viewer)
        .await
        .assert_ok()
        .assert_json_path("total", 1)
        .assert_json_path("data.0.id", video.id);

    app.get(format!("/admin/media/search?ids={},{},999", harbour.id, video.id))
        .acting_as(&viewer)
        .await
        .assert_ok()
        .assert_json_count_at("data", 2);

    Ok(())
}

#[laravel::test]
async fn screens_know_who_can_upload(app: Application) -> laravel::Result<()> {
    let author = User::factory().role(Role::Author).create().await?;
    let viewer = User::factory().role(Role::Viewer).create().await?;

    app.get("/admin")
        .acting_as(&author)
        .await
        .assert_inertia()
        .equals("auth.can.viewMedia", true)
        .equals("auth.can.uploadMedia", true);

    app.get("/admin")
        .acting_as(&viewer)
        .await
        .assert_inertia()
        .equals("auth.can.viewMedia", true)
        .equals("auth.can.uploadMedia", false);

    Ok(())
}

/// The start of a WOFF2 file: its signature and enough header for its type to be recognised.
fn woff2() -> Vec<u8> {
    let mut bytes = b"wOF2\x00\x01\x00\x00".to_vec();
    bytes.resize(64, 0);
    bytes
}
