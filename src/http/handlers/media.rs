use std::collections::HashMap;
use std::path::Path;

use laravel::http::{Created, UploadedFile};
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::validation::ValidatesRequest;
use serde::Serialize;
use serde_json::{Value, json};

use crate::http::{media_json, toast};
use crate::jobs::MakeImageVariants;
use crate::models::{AuthorType, FocalPoint, Media, MediaKind, MediaPolicy, User};

#[laravel::query]
#[derive(Serialize)]
pub struct MediaFilters {
    #[validate(max_length(100))]
    q: Option<String>,
    kind: Option<MediaKind>,
}

/// One file per request, so the library can show each upload's progress and problems on its own.
#[laravel::input]
#[validate(authorize(MediaPolicy::create))]
pub struct NewMedia {
    #[validate(
        required,
        mimes(
            "image/jpeg",
            "image/png",
            "image/gif",
            "image/webp",
            "video/mp4",
            "video/webm",
            "application/font-woff",
            "application/pdf"
        ),
        max_kilobytes(51200)
    )]
    file: UploadedFile,
}

#[laravel::input]
pub struct MediaDetails {
    #[validate(max_length(300))]
    alt: Option<String>,
    #[validate(max_length(1000))]
    caption: Option<String>,
    focal_point: Option<FocalPointInput>,
}

impl ValidatesRequest for MediaDetails {
    async fn authorize(request: &Request) -> laravel::Result<bool> {
        let media: Media = request.model("media").await?;

        request.can(MediaPolicy::update, &media).await
    }
}

#[laravel::input]
pub struct FocalPointInput {
    #[validate(required, between(0.0, 1.0))]
    x: f64,
    #[validate(required, between(0.0, 1.0))]
    y: f64,
}

pub async fn index(
    Authenticated(user): Authenticated<User>,
    Query(filters): Query<MediaFilters>,
) -> laravel::Result<Page> {
    user.authorize(MediaPolicy::view_any, ()).await?;

    let found = Media::query()
        .filter(
            filters
                .q
                .as_ref()
                .map(|q| Media::filename.contains(q) | Media::alt.contains(q)),
        )
        .filter(
            filters
                .kind
                .map(|kind| Media::mime_type.starts_with(kind.mime_prefix())),
        )
        .order_by(Media::created_at.desc())
        .order_by(Media::id.desc())
        .paginate(48)
        .await?
        .appends(&filters);

    let uploaders: HashMap<u64, String> = User::query()
        .filter(User::id.is_in(found.items().iter().filter_map(|media| media.uploaded_by_id)))
        .get()
        .await?
        .into_iter()
        .map(|uploader| (uploader.id, uploader.name))
        .collect();

    let mut items = Vec::new();
    for media in found.items() {
        let mut item = media_json::summary(media).await?;
        item["uploadedBy"] = json!(media.uploaded_by_id.and_then(|id| uploaders.get(&id)));
        item["canDelete"] = json!(user.can(MediaPolicy::delete, media).await?);
        items.push(item);
    }
    let mut media = serde_json::to_value(&found)?;
    media["data"] = Value::Array(items);

    let can = json!({ "upload": user.can(MediaPolicy::create, ()).await? });

    Ok(inertia::render("media/Index", props! { media, filters, can }))
}

/// Answers the new item as JSON: uploads are sent one by one from the library and the media picker.
pub async fn store(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<NewMedia>,
) -> laravel::Result<Created<Value>> {
    let file = input.file;
    let mime_type = mime_type_of(&file).or_abort(422)?.to_owned();
    let (width, height) = match mime_type.starts_with("image/") {
        true => dimensions(file.path()).unzip(),
        false => (None, None),
    };

    let now = laravel::now();
    let path = file
        .store(format!("media/{}/{:02}", now.year(), now.month()))
        .disk("public")
        .await?;

    let media = create!(Media {
        disk: "public",
        path,
        filename: file.client_name().chars().take(255).collect::<String>(),
        mime_type,
        size: file.size(),
        width,
        height,
        uploaded_by_type: AuthorType::User,
        uploaded_by_id: Some(user.id),
    })
    .await?;

    let summary = media_json::summary(&media).await?;
    if media.kind() == MediaKind::Image {
        MakeImageVariants { media }.dispatch().await?;
    }

    Ok(Created(summary))
}

pub async fn update(mut media: Media, Valid(input): Valid<MediaDetails>) -> laravel::Result<Redirect> {
    update!(media {
        alt: input.alt.filter(|alt| !alt.is_empty()),
        caption: input.caption.filter(|caption| !caption.is_empty()),
        focal_point: input.focal_point.map(|point| FocalPoint { x: point.x, y: point.y }),
    })
    .await?;

    toast::success(format!("{} has been saved.", media.filename))?;

    Ok(Redirect::back())
}

/// Pages and records that used the file show a placeholder in its place.
pub async fn destroy(Authenticated(user): Authenticated<User>, media: Media) -> laravel::Result<Redirect> {
    user.authorize(MediaPolicy::delete, &media).await?;

    media.delete_files().await?;
    let filename = media.filename.clone();
    media.delete().await?;

    toast::success(format!("{filename} has been removed."))?;

    Ok(Redirect::back())
}

/// An image's size, read from its header without decoding it.
fn dimensions(path: &Path) -> Option<(i32, i32)> {
    let (width, height) = image::ImageReader::open(path)
        .ok()?
        .with_guessed_format()
        .ok()?
        .into_dimensions()
        .ok()?;

    Some((i32::try_from(width).ok()?, i32::try_from(height).ok()?))
}

/// What the file's bytes say it is. Both kinds of web font are detected as `application/font-woff`,
/// and are filed under their own `font/` types so the library can tell them from documents.
fn mime_type_of(file: &UploadedFile) -> Option<&str> {
    match (file.content_type()?, file.extension()) {
        ("application/font-woff", Some("woff2")) => Some("font/woff2"),
        ("application/font-woff", _) => Some("font/woff"),
        (mime_type, _) => Some(mime_type),
    }
}
