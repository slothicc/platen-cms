use app::actions::theme as theme_actions;
use app::models::{Document, DocumentKind, Media, Revision, Role, User};
use app::theme;
use laravel::model::create;
use laravel::testing::prelude::*;
use serde_json::{Value, json};

fn with(path: &str, value: Value) -> Value {
    let mut theme = theme::default_content();
    let (parent, key) = path.rsplit_once('/').unwrap();
    theme.pointer_mut(parent).unwrap()[key] = value;
    theme
}

fn problems(theme: &Value) -> Vec<String> {
    match theme::validate(theme) {
        Ok(()) => Vec::new(),
        Err(invalid) => invalid.errors.into_iter().map(|error| error.path).collect(),
    }
}

#[test]
fn the_default_theme_is_valid() {
    assert_eq!(problems(&theme::default_content()), Vec::<String>::new());
}

#[test]
fn a_theme_must_define_what_the_blocks_use() {
    let mut theme = theme::default_content();
    theme["schemes"]["light"].as_object_mut().unwrap().remove("primary");
    theme["spacing"].as_object_mut().unwrap().remove("section");
    theme["type"]["steps"].as_object_mut().unwrap().remove("h1");
    theme["fonts"].as_object_mut().unwrap().remove("heading");

    let mut found = problems(&theme);
    found.sort();

    assert_eq!(
        found,
        [
            "/fonts/heading",
            "/schemes/light/primary",
            "/spacing/section",
            "/type/steps/h1",
        ]
    );
}

#[test]
fn every_scheme_answers_every_colour() {
    let mut theme = theme::default_content();
    theme["schemes"]["dark"].as_object_mut().unwrap().remove("muted");
    theme["schemes"]["dark"]["accent"] = json!("#ff0000");

    assert_eq!(problems(&theme), ["/schemes/dark/muted", "/schemes/light/accent"]);

    theme["schemes"]["dark"]["muted"] = json!("#999");
    assert_eq!(problems(&theme), ["/schemes/light/accent"]);
}

#[test]
fn values_that_could_break_out_of_the_stylesheet_are_rejected() {
    for (path, value) in [
        ("/schemes/light/text", "red; } body { display: none"),
        ("/schemes/light/text", "not a colour!"),
        ("/fonts/body", "Inter; } a {"),
        ("/shadow/card", "url(https://example.com/x.png)"),
        ("/spacing/md", "1rem /* hi */"),
        ("/gradient/aurora", "token:color.primary"),
        ("/radius/sm", ""),
    ] {
        assert_eq!(problems(&with(path, json!(value))), [path], "{path}: {value}");
    }
}

#[test]
fn colours_can_be_hex_keywords_or_functions() {
    for colour in [
        "#fff",
        "#4f46e5",
        "#4f46e5cc",
        "rebeccapurple",
        "oklch(60% 0.2 270)",
        "rgb(10 20 30 / 0.5)",
    ] {
        assert_eq!(
            problems(&with("/schemes/light/surface", json!(colour))),
            Vec::<String>::new(),
            "{colour}"
        );
    }
}

#[test]
fn breakpoints_grow_and_use_lengths() {
    assert_eq!(problems(&with("/breakpoints/md", json!("30rem"))), ["/breakpoints/md"]);
    assert_eq!(problems(&with("/breakpoints/md", json!("48"))), ["/breakpoints/md"]);
    assert_eq!(problems(&with("/breakpoints/md", json!("800px"))), Vec::<String>::new());
    assert_eq!(
        problems(&with("/breakpoints/xxl", json!("90rem"))),
        ["/breakpoints/xxl"]
    );
}

#[test]
fn the_type_scale_needs_sensible_numbers() {
    assert_eq!(problems(&with("/type/fluid/max_vw", json!(300))), ["/type/fluid"]);
    assert_eq!(problems(&with("/type/ratio", json!([1.2]))), ["/type/ratio"]);
    assert_eq!(problems(&with("/type/ratio", json!([0.5, 1.3]))), ["/type/ratio"]);
    assert_eq!(problems(&with("/type/steps/h1", json!(1.5))), ["/type/steps/h1"]);
}

#[test]
fn names_are_lowercase_words_and_unknown_groups_are_rejected() {
    let mut theme = theme::default_content();
    theme["radius"]["Big One"] = json!("2rem");
    theme["motion"] = json!({});

    let mut found = problems(&theme);
    found.sort();

    assert_eq!(found, ["/motion", "/radius/Big One"]);
}

#[test]
fn effects_follow_their_trigger() {
    for (path, value) in [
        ("/effects/reveal-up/trigger", json!("on-click")),
        ("/effects/reveal-up/to", json!({ "opacity": 1 })),
        ("/effects/reveal-up/from", json!({})),
        ("/effects/reveal-up/from", json!({ "opacity": 2 })),
        ("/effects/reveal-up/from", json!({ "translateY": "url(x)" })),
        ("/effects/reveal-up/from", json!({ "color": "red" })),
        ("/effects/reveal-up/from", json!({ "shadow": "card" })),
        ("/effects/reveal-up/duration", json!("glacial")),
        ("/effects/reveal-up/easing", json!("bounce")),
        ("/effects/hover-lift/from", json!({ "opacity": 0 })),
        ("/effects/hover-lift/to", json!({ "shadow": "missing" })),
        ("/effects/parallax-slow/duration", json!("slow")),
        (
            "/effects/Bad Name",
            json!({ "trigger": "hover", "to": { "scale": 1.1 } }),
        ),
    ] {
        let invalid = problems(&with(path, value.clone()));
        assert!(!invalid.is_empty(), "{path}: {value}");
        assert!(
            invalid.iter().all(|found| found.starts_with("/effects/")),
            "{path}: {invalid:?}"
        );
    }

    for (path, missing) in [
        ("/effects/fade-in", "from"),
        ("/effects/hover-lift", "to"),
        ("/effects/parallax-slow", "from"),
    ] {
        let mut theme = theme::default_content();
        theme
            .pointer_mut(path)
            .unwrap()
            .as_object_mut()
            .unwrap()
            .remove(missing);
        assert_eq!(problems(&theme), [format!("{path}/{missing}")]);
    }
}

#[test]
fn effects_may_be_added_and_removed() {
    let mut theme = with(
        "/effects/spin-in",
        json!({ "trigger": "in-view", "from": { "rotate": -12, "blur": "4px", "translateX": "-10%" }, "duration": "fast" }),
    );
    assert_eq!(problems(&theme), Vec::<String>::new());

    theme["effects"] = json!({});
    assert_eq!(problems(&theme), Vec::<String>::new());
}

#[laravel::test]
async fn the_theme_starts_from_the_default(_app: Application) -> laravel::Result<()> {
    let editor = User::factory().role(Role::Editor).create().await?;

    assert_eq!(theme_actions::tokens().await?, theme::default_content());

    let created = theme_actions::document(&editor).await?;
    let again = theme_actions::document(&editor).await?;

    assert_eq!(created.id, again.id);
    assert_eq!(created.kind, DocumentKind::Theme);
    assert_eq!(
        Document::query()
            .filter(Document::kind.eq(DocumentKind::Theme))
            .count()
            .await?,
        1
    );
    assert_eq!(
        Revision::find_or_fail(created.draft_revision_id.unwrap())
            .await?
            .content,
        theme::default_content()
    );

    Ok(())
}

#[laravel::test]
async fn editors_open_the_theme_and_authors_cannot(app: Application) -> laravel::Result<()> {
    let editor = User::factory().role(Role::Editor).create().await?;
    let author = User::factory().role(Role::Author).create().await?;

    app.get("/admin/theme")
        .acting_as(&editor)
        .await
        .assert_ok()
        .assert_inertia()
        .component("theme/Edit")
        .equals("draft.content", theme::default_content())
        .equals("draft.number", 1)
        .equals("lock.mine", true)
        .equals("workingCopy", Value::Null);

    app.get("/admin/theme").acting_as(&author).await.assert_forbidden();
    app.put("/admin/theme/working-copy")
        .acting_as(&author)
        .json(json!({ "base_revision_id": 1, "content": theme::default_content() }))
        .await
        .assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn saving_the_theme_writes_a_new_version(app: Application) -> laravel::Result<()> {
    let editor = User::factory().role(Role::Editor).create().await?;
    let document = theme_actions::document(&editor).await?;
    let base = document.draft_revision_id.unwrap();
    let rebranded = with("/schemes/light/primary", json!("#0f766e"));

    app.put("/admin/theme")
        .acting_as(&editor)
        .json(json!({ "base_revision_id": base, "content": rebranded }))
        .await
        .assert_redirect_to("/admin/theme");

    let document = Document::find_or_fail(document.id).await?;
    let saved = Revision::find_or_fail(document.draft_revision_id.unwrap()).await?;
    assert_eq!(saved.number, 2);
    assert_eq!(saved.content, rebranded);
    assert_eq!(theme_actions::tokens().await?, rebranded);

    Ok(())
}

#[laravel::test]
async fn an_invalid_theme_comes_back_as_errors_on_its_path(app: Application) -> laravel::Result<()> {
    let editor = User::factory().role(Role::Editor).create().await?;
    let document = theme_actions::document(&editor).await?;

    app.put("/admin/theme")
        .acting_as(&editor)
        .json(json!({
            "base_revision_id": document.draft_revision_id,
            "content": with("/schemes/dark/surface", json!("nope!")),
        }))
        .await
        .assert_invalid(&["content.schemes.dark.surface"]);

    assert_eq!(
        Revision::query()
            .filter(Revision::document_id.eq(document.id))
            .count()
            .await?,
        1
    );

    Ok(())
}

#[laravel::test]
async fn autosaving_keeps_unfinished_tokens_without_checking_them(app: Application) -> laravel::Result<()> {
    let editor = User::factory().role(Role::Editor).create().await?;
    let document = theme_actions::document(&editor).await?;
    let unfinished = with("/schemes/light/primary", json!("#0f7"));

    app.put("/admin/theme/working-copy")
        .acting_as(&editor)
        .json(json!({ "base_revision_id": document.draft_revision_id, "content": unfinished }))
        .await
        .assert_ok();

    app.get("/admin/theme")
        .acting_as(&editor)
        .await
        .assert_inertia()
        .equals("workingCopy.content", unfinished)
        .equals("workingCopy.mine", true);

    Ok(())
}

fn with_font(source: Value) -> Value {
    with(
        "/fonts/heading",
        json!({ "stack": "serif", "family": "Fraunces", "source": source, "weight": "100 900" }),
    )
}

#[test]
fn a_font_file_comes_with_its_family_and_weight() {
    assert_eq!(problems(&with_font(json!(12))), Vec::<String>::new());
    assert_eq!(problems(&with_font(json!(0))), ["/fonts/heading/source"]);
    assert_eq!(problems(&with_font(json!("12"))), ["/fonts/heading/source"]);

    let mut theme = with_font(json!(12));
    theme["fonts"]["heading"]["weight"] = json!(null);
    assert_eq!(problems(&theme), ["/fonts/heading"]);

    let mut theme = with_font(json!(12));
    theme["fonts"]["heading"]["family"] = json!("Fraunces; } a {");
    assert_eq!(problems(&theme), ["/fonts/heading/family"]);

    let mut theme = with_font(json!(null));
    theme["fonts"]["heading"]["weight"] = json!(null);
    assert_eq!(problems(&theme), ["/fonts/heading"]);

    let mut theme = with_font(json!(12));
    theme["fonts"]["heading"]["weight"] = json!("bold");
    assert_eq!(problems(&theme), ["/fonts/heading/weight"]);

    assert_eq!(problems(&with("/fonts/heading", json!("serif"))), ["/fonts/heading"]);
}

#[laravel::test]
async fn font_files_must_be_web_fonts_in_the_library(app: Application) -> laravel::Result<()> {
    let editor = User::factory().role(Role::Editor).create().await?;
    let document = theme_actions::document(&editor).await?;
    let base = document.draft_revision_id.unwrap();
    let photo = Media::factory().create().await?;
    let font = create!(Media::factory() {
        path: "media/2026/12/fraunces.woff2",
        filename: "fraunces.woff2",
        mime_type: "font/woff2",
        width: None::<i32>,
        height: None::<i32>,
    })
    .await?;

    for source in [json!(photo.id), json!(font.id + 1000)] {
        app.put("/admin/theme")
            .acting_as(&editor)
            .json(json!({ "base_revision_id": base, "content": with_font(source) }))
            .await
            .assert_invalid(&["content.fonts.heading.source"]);
    }

    app.put("/admin/theme")
        .acting_as(&editor)
        .json(json!({ "base_revision_id": base, "content": with_font(json!(font.id)) }))
        .await
        .assert_redirect_to("/admin/theme");

    let site = theme_actions::site().await?;
    assert_eq!(site["fontFiles"][font.id.to_string()], json!(font.url().await?));

    Ok(())
}
