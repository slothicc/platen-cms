use laravel::auth::policy;
use laravel::model::{Faker, HasMany, IntoCreate, create, factory, model};
use laravel::prelude::*;
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

use crate::collections::Schema;
use crate::models::{Document, Role, User};

/// A content type, such as Posts or Team Members. Its records are documents of kind `record`.
#[model(route_key = "handle")]
pub struct Collection {
    pub id: u64,
    pub handle: String,
    pub name: String,
    pub singular_name: String,
    /// A Lucide icon name for the admin's navigation.
    pub icon: Option<String>,
    pub schema: Schema,
    #[default]
    pub schema_version: i32,
    pub route_pattern: Option<String>,
    #[default]
    pub source: CollectionSource,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,

    #[has_many]
    pub records: HasMany<Document>,
}

impl Collection {
    /// The core collection that holds the fields every page has. Pages are documents of their own kind,
    /// edited in the page editor, so this collection has a schema but no records.
    pub const PAGES: &str = "pages";

    pub fn holds_pages(&self) -> bool {
        self.handle == Self::PAGES
    }

    pub async fn pages() -> laravel::Result<Collection> {
        Collection::query()
            .filter(Collection::handle.eq(Self::PAGES))
            .first_or_fail()
            .await
    }
}

/// Where a collection's definition comes from. Core collections ship with Platen and can't be removed.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum CollectionSource {
    Core,
    #[default]
    App,
    Package,
}

pub struct CollectionPolicy;

#[policy]
impl CollectionPolicy {
    /// Defining content types shapes the whole site, so only admins do it.
    pub fn manage(user: &User) -> bool {
        user.role == Role::Admin
    }

    pub fn delete(user: &User, collection: &Collection) -> bool {
        user.role == Role::Admin && collection.source != CollectionSource::Core
    }
}

#[factory(Collection)]
pub struct CollectionFactory;

impl CollectionFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<Collection> {
        let handle = fake.unique().word();

        create!(Collection {
            name: format!("{handle}s"),
            singular_name: handle.clone(),
            handle,
            schema: Schema::default(),
        })
    }

    pub fn handle(self, handle: &str) -> Self {
        let handle = handle.to_owned();
        self.state(move |collection, _| collection.handle(handle.clone()))
    }

    pub fn route_pattern(self, pattern: &str) -> Self {
        let pattern = pattern.to_owned();
        self.state(move |collection, _| collection.route_pattern(Some(pattern.clone())))
    }

    pub fn schema(self, schema: serde_json::Value) -> Self {
        let schema = Schema::parse(schema).expect("the factory's schema should be readable");
        self.state(move |collection, _| collection.schema(schema.clone()))
    }
}
