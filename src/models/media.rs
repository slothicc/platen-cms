use laravel::auth::policy;
use laravel::db::{self, Json};
use laravel::model::{Faker, IntoCreate, create, factory, model};
use laravel::prelude::Enum;
use laravel::storage;
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

use crate::models::{AuthorType, Role, User};

/// A file in the media library: an image, a video, a web font or a document, stored on `disk` at `path`. Pages and
/// records refer to it by id.
#[model(table = "media")]
pub struct Media {
    pub id: u64,
    pub disk: String,
    pub path: String,
    /// The name it was uploaded with, for people to recognise it by. Never used as a path.
    pub filename: String,
    pub mime_type: String,
    pub size: u64,
    pub width: Option<i32>,
    pub height: Option<i32>,
    pub alt: Option<String>,
    pub caption: Option<String>,
    pub focal_point: Option<FocalPoint>,
    /// Smaller copies of an image for responsive `srcset`s, made on the queue after upload.
    #[default]
    pub variants: Json<Vec<Variant>>,
    pub uploaded_by_type: AuthorType,
    pub uploaded_by_id: Option<u64>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

/// The point to keep in view when an image is cropped, from 0 to 1 across and down.
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize, db::Json)]
pub struct FocalPoint {
    pub x: f64,
    pub y: f64,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Variant {
    pub width: u32,
    pub height: u32,
    pub path: String,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum MediaKind {
    Image,
    Video,
    Font,
    Document,
}

impl MediaKind {
    /// The start of the MIME types each kind covers, for filtering the library.
    pub fn mime_prefix(self) -> &'static str {
        match self {
            MediaKind::Image => "image/",
            MediaKind::Video => "video/",
            MediaKind::Font => "font/",
            MediaKind::Document => "application/",
        }
    }
}

impl Media {
    pub fn kind(&self) -> MediaKind {
        match self.mime_type.split('/').next() {
            Some("image") => MediaKind::Image,
            Some("video") => MediaKind::Video,
            Some("font") => MediaKind::Font,
            _ => MediaKind::Document,
        }
    }

    pub async fn url(&self) -> laravel::Result<String> {
        storage::disk(&self.disk)?.url(&self.path).await
    }

    /// Removes the file and every variant from storage. The row is the caller's to delete.
    pub async fn delete_files(&self) -> laravel::Result<()> {
        let disk = storage::disk(&self.disk)?;
        disk.delete(&self.path).await?;
        for variant in self.variants.iter() {
            disk.delete(&variant.path).await?;
        }

        Ok(())
    }
}

pub struct MediaPolicy;

#[policy]
impl MediaPolicy {
    pub fn view_any(_user: &User) -> bool {
        true
    }

    pub fn create(user: &User) -> bool {
        user.role != Role::Viewer
    }

    pub fn update(user: &User, _media: &Media) -> bool {
        user.role != Role::Viewer
    }

    /// Files may be in use anywhere on the site, so authors only remove their own.
    pub fn delete(user: &User, media: &Media) -> bool {
        user.can_design()
            || (user.role == Role::Author
                && media.uploaded_by_type == AuthorType::User
                && media.uploaded_by_id == Some(user.id))
    }
}

#[factory(Media)]
pub struct MediaFactory;

impl MediaFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<Media> {
        let name = fake.unique().word();

        create!(Media {
            disk: "public",
            path: format!("media/{name}.jpg"),
            filename: format!("{name}.jpg"),
            mime_type: "image/jpeg",
            size: 120_000,
            width: Some(1600),
            height: Some(900),
            uploaded_by_type: AuthorType::User,
        })
    }

    pub fn uploaded_by(self, user: &User) -> Self {
        let id = user.id;
        self.state(move |media, _| media.uploaded_by_id(Some(id)))
    }
}
