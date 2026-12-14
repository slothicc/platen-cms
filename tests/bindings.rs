use app::actions::content::{self, NewDocument};
use app::blocks::{self, InvalidContent};
use app::models::{Collection, DocumentKind, User};
use laravel::testing::prelude::*;
use serde_json::{Value, json};

fn page(blocks: Value) -> Value {
    json!({ "schema_version": 1, "template": "default", "meta": {}, "blocks": blocks })
}

fn people(binding: Value, children: Value) -> Value {
    page(json!([{ "id": "people", "type": "repeat", "binding": binding, "children": children }]))
}

fn name(bind: &str) -> Value {
    json!([{ "id": "name", "type": "heading", "props": { "text": { "$bind": bind } } }])
}

fn problems(content: Value) -> Vec<String> {
    blocks::validate(&content)
        .expect_err("the content should be invalid")
        .errors
        .into_iter()
        .map(|error| error.path)
        .collect()
}

#[test]
fn bound_props_stand_in_for_required_values_inside_repeats() {
    let bindings = blocks::validate(&people(
        json!({ "source": "collection:team", "sort": "-title", "limit": 6 }),
        name("record.contact.email"),
    ))
    .expect("the content should be valid");

    assert_eq!(bindings.repeats[0].path, "/blocks/0/binding");
    assert_eq!(bindings.repeats[0].collection, "team");
    assert_eq!(bindings.repeats[0].sort.as_deref(), Some("title"));
    assert_eq!(bindings.props[0].path, "/blocks/0/children/0/props/text");
    assert_eq!(bindings.props[0].field, ["contact", "email"]);
}

#[test]
fn bindings_must_be_well_formed_and_inside_a_bound_repeat() {
    assert_eq!(
        problems(page(json!([
            { "id": "a", "type": "heading", "props": { "text": { "$bind": "record.title" } } },
            { "id": "b", "type": "repeat", "children": name("record.title") },
            { "id": "c", "type": "stack", "binding": { "source": "collection:team" } },
        ]))),
        [
            "/blocks/0/props/text",
            "/blocks/1/children/0/props/text",
            "/blocks/2/binding",
        ]
    );

    assert_eq!(
        problems(people(
            json!({ "source": "team", "filter": { "role": ["a"] }, "sort": "Title", "limit": 500, "page": 2 }),
            name("record.title"),
        )),
        [
            "/blocks/0/binding/page",
            "/blocks/0/binding/source",
            "/blocks/0/binding/filter/role",
            "/blocks/0/binding/sort",
            "/blocks/0/binding/limit",
        ]
    );

    assert_eq!(
        problems(people(json!({ "source": "collection:team" }), name("title"))),
        ["/blocks/0/children/0/props/text"]
    );
}

#[test]
fn binding_a_prop_is_a_layout_change() {
    let bound = people(json!({ "source": "collection:team" }), name("record.title"));
    let typed = people(
        json!({ "source": "collection:team" }),
        json!([{ "id": "name", "type": "heading", "props": { "text": "Grace" } }]),
    );

    assert_ne!(blocks::layout(&bound), blocks::layout(&typed));
}

async fn save(author: &User, content: Value) -> Result<(), Vec<String>> {
    let new = NewDocument {
        kind: DocumentKind::Page,
        title: "Team".into(),
        slug: Some("team".into()),
        content,
    };

    match content::create_document(author, new).await {
        Ok(_) => Ok(()),
        Err(error) => Err(error
            .downcast_ref::<InvalidContent>()
            .expect("the content should be rejected")
            .errors
            .iter()
            .map(|error| error.path.clone())
            .collect()),
    }
}

#[laravel::test]
async fn bindings_name_collections_and_fields_that_exist(_app: Application) -> laravel::Result<()> {
    let designer = User::factory().admin().create().await?;
    Collection::factory()
        .handle("team")
        .schema(json!({ "fields": [
            { "handle": "role", "label": "Role", "type": "text" },
            { "handle": "links", "label": "Links", "type": "repeater", "fields": [
                { "handle": "href", "label": "Address", "type": "link" },
            ] },
        ] }))
        .create()
        .await?;

    assert_eq!(
        save(
            &designer,
            people(json!({ "source": "collection:venues" }), name("record.title"))
        )
        .await,
        Err(vec!["/blocks/0/binding/source".to_owned()])
    );
    assert_eq!(
        save(
            &designer,
            page(json!([{
                "id": "people",
                "type": "repeat",
                "binding": { "source": "collection:team", "filter": { "team": "navy" }, "sort": "age" },
                "children": [
                    { "id": "a", "type": "heading", "props": { "text": { "$bind": "record.nickname" } } },
                    { "id": "b", "type": "heading", "props": { "text": { "$bind": "record.links" } } },
                    { "id": "c", "type": "heading", "props": { "text": { "$bind": "record.role.name" } } },
                ],
            }])),
        )
        .await,
        Err(vec![
            "/blocks/0/binding/filter/team".to_owned(),
            "/blocks/0/binding/sort".to_owned(),
            "/blocks/0/children/0/props/text".to_owned(),
            "/blocks/0/children/1/props/text".to_owned(),
            "/blocks/0/children/2/props/text".to_owned(),
        ])
    );
    assert_eq!(
        save(
            &designer,
            people(
                json!({ "source": "collection:team", "filter": { "role": "Admiral" }, "sort": "-title" }),
                name("record.role")
            ),
        )
        .await,
        Ok(())
    );

    Ok(())
}

#[laravel::test]
async fn previews_load_a_collections_latest_record_values(app: Application) -> laravel::Result<()> {
    let editor = User::factory().create().await?;
    let team = Collection::factory()
        .handle("team")
        .route_pattern("/team/{slug}")
        .schema(json!({ "fields": [{ "handle": "role", "label": "Role", "type": "text" }] }))
        .create()
        .await?;
    let grace = content::create_record(&editor, &team, "Grace".into(), "grace".into()).await?;
    let draft = grace.draft_revision_id.unwrap();
    let fields = json!({ "schema_version": 1, "fields": { "role": "Admiral" } });
    content::commit_revision(&grace, &editor, draft, fields, None).await?;

    app.get("/admin/collections/team/binding-data")
        .acting_as(&editor)
        .await
        .assert_ok()
        .assert_json_path("collection.fields.0.handle", "role")
        .assert_json_path("records.0.title", "Grace")
        .assert_json_path("records.0.url", "/team/grace")
        .assert_json_path("records.0.fields.role", "Admiral");

    Ok(())
}
