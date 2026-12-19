use app::actions::content::{self, NewDocument};
use app::actions::patterns;
use app::blocks;
use app::models::{Document, DocumentKind, Role, User};
use laravel::testing::prelude::*;
use serde_json::json;

#[test]
fn every_starter_is_a_valid_pattern_with_its_own_handle() {
    let starters = patterns::starters();
    assert_eq!(starters.len(), 11);

    let mut handles: Vec<_> = starters.iter().map(|starter| starter.slug.as_str()).collect();
    handles.sort_unstable();
    handles.dedup();
    assert_eq!(handles.len(), starters.len(), "handles are unique");

    for starter in &starters {
        if let Err(invalid) = blocks::validate_pattern(&starter.content) {
            panic!("{} isn't a valid pattern: {:?}", starter.slug, invalid.errors);
        }
        assert!(
            starter.content["description"]
                .as_str()
                .is_some_and(|text| !text.is_empty()),
            "{} says what it is for",
            starter.slug
        );
        assert!(
            starter.content["category"].is_string(),
            "{} has a category",
            starter.slug
        );
    }
}

#[laravel::test]
async fn pages_can_use_every_starter_without_filling_anything_in(_app: Application) -> laravel::Result<()> {
    let designer = User::factory().role(Role::Editor).create().await?;
    let added = patterns::install_starters(&designer).await?;

    let instances: Vec<_> = added
        .iter()
        .enumerate()
        .map(|(index, pattern)| {
            json!({ "id": format!("p{index}"), "type": "pattern", "props": { "pattern": pattern.id.to_string(), "values": {} } })
        })
        .collect();
    let page = content::create_document(
        &designer,
        NewDocument {
            kind: DocumentKind::Page,
            title: "Showcase".into(),
            slug: Some("showcase".into()),
            content: content::blank_page(),
        },
    )
    .await?;
    let content = json!({ "schema_version": 1, "template": "default", "meta": {}, "blocks": instances });

    // The defaults alone make every pattern a page can save, so a new instance is never invalid.
    let saved = content::commit_revision(&page, &designer, page.draft_revision_id.unwrap(), content, None).await;
    if let Err(error) = &saved {
        panic!("a page using every starter should save: {error:?}");
    }

    Ok(())
}

#[laravel::test]
async fn adding_the_starters_leaves_patterns_the_site_already_has(_app: Application) -> laravel::Result<()> {
    let designer = User::factory().role(Role::Editor).create().await?;
    assert_eq!(patterns::missing_starters().await?.len(), 11);

    let first = patterns::install_starters(&designer).await?;
    assert_eq!(first.len(), 11);
    assert!(patterns::missing_starters().await?.is_empty());
    assert!(patterns::install_starters(&designer).await?.is_empty());
    assert_eq!(
        Document::query()
            .filter(Document::kind.eq(DocumentKind::Pattern))
            .count()
            .await?,
        11
    );

    Ok(())
}

#[laravel::test]
async fn designers_add_the_starters_from_the_patterns_screen(app: Application) -> laravel::Result<()> {
    let designer = User::factory().role(Role::Editor).create().await?;
    let author = User::factory().role(Role::Author).create().await?;

    app.post("/admin/patterns/starters")
        .acting_as(&author)
        .await
        .assert_forbidden();

    app.get("/admin/patterns")
        .acting_as(&designer)
        .await
        .assert_inertia()
        .equals("missingStarters", 11);

    app.post("/admin/patterns/starters")
        .acting_as(&designer)
        .await
        .assert_redirect_to("/admin/patterns");

    app.get("/admin/patterns")
        .acting_as(&designer)
        .await
        .assert_inertia()
        .equals("missingStarters", 0)
        .satisfies("patterns", |patterns: Vec<serde_json::Value>| patterns.len() == 11);

    Ok(())
}
