use std::collections::HashMap;

use laravel::db::{self, col};
use laravel::str::Uuid;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use crate::actions::content::{self, NewDocument};
use crate::models::{Document, DocumentKind, Revision, User};

/// A pattern the site can start from. They are plain pattern documents once added, so a site changes them
/// freely, and adding them again never touches one that is already there.
#[derive(Debug, Deserialize)]
pub struct Starter {
    pub title: String,
    pub slug: String,
    pub content: Value,
}

const STARTERS: [&str; 11] = [
    include_str!("../../resources/patterns/hero-centered.json"),
    include_str!("../../resources/patterns/hero-split.json"),
    include_str!("../../resources/patterns/hero-gradient.json"),
    include_str!("../../resources/patterns/feature-list.json"),
    include_str!("../../resources/patterns/card-grid.json"),
    include_str!("../../resources/patterns/pricing.json"),
    include_str!("../../resources/patterns/cta.json"),
    include_str!("../../resources/patterns/faq.json"),
    include_str!("../../resources/patterns/team-card.json"),
    include_str!("../../resources/patterns/testimonial.json"),
    include_str!("../../resources/patterns/logo-wall.json"),
];

pub fn starters() -> Vec<Starter> {
    STARTERS
        .iter()
        .map(|source| serde_json::from_str(source).expect("starter patterns are valid JSON"))
        .collect()
}

/// The starters whose handle no pattern on the site has yet.
pub async fn missing_starters() -> laravel::Result<Vec<Starter>> {
    let taken: Vec<Option<String>> = Document::query()
        .filter(Document::kind.eq(DocumentKind::Pattern))
        .get()
        .await?
        .into_iter()
        .map(|pattern| pattern.slug)
        .collect();

    Ok(starters()
        .into_iter()
        .filter(|starter| !taken.contains(&Some(starter.slug.clone())))
        .collect())
}

/// Adds the starters the site doesn't have yet, as patterns `author` made.
pub async fn install_starters(author: &User) -> laravel::Result<Vec<Document>> {
    let mut added = Vec::new();

    for starter in missing_starters().await? {
        added.push(
            content::create_document(
                author,
                NewDocument {
                    kind: DocumentKind::Pattern,
                    title: starter.title,
                    slug: Some(starter.slug),
                    content: starter.content,
                },
            )
            .await?,
        );
    }

    Ok(added)
}

/// Every pattern with its latest saved version, for the editors that insert patterns and show them. The
/// parameters and blocks are what a page's `pattern` blocks expand into.
pub async fn library() -> laravel::Result<Vec<Value>> {
    let patterns = Document::query()
        .filter(Document::kind.eq(DocumentKind::Pattern))
        .order_by(Document::title)
        .order_by(Document::id)
        .get()
        .await?;

    let mut library = Vec::with_capacity(patterns.len());
    for pattern in patterns {
        let Some(revision) = (match pattern.draft_revision_id {
            Some(id) => Revision::find(id).await?,
            None => None,
        }) else {
            continue;
        };

        library.push(json!({
            "id": pattern.id,
            "title": pattern.title,
            "slug": pattern.slug,
            "content": revision.content,
        }));
    }

    Ok(library)
}

/// A page that uses a pattern.
#[derive(Debug, Serialize, PartialEq, Eq)]
pub struct Usage {
    pub id: Uuid,
    pub title: String,
}

#[derive(db::FromRow)]
struct PageContent {
    id: Uuid,
    title: String,
    content: Value,
}

/// Which pages use each pattern, by their latest saved version.
pub async fn usage() -> laravel::Result<HashMap<Uuid, Vec<Usage>>> {
    let pages: Vec<PageContent> = db::table("documents as d")
        .join("revisions as r", col("r.id").eq(col("d.draft_revision_id")))
        .filter(col("d.kind").eq("page"))
        .select(["d.id", "d.title", "r.content"])
        .order_by(col("d.title"))
        .get()
        .await?;

    let mut used: HashMap<Uuid, Vec<Usage>> = HashMap::new();
    for page in pages {
        let mut found = Vec::new();
        instances(page.content.get("blocks"), &mut found);
        found.sort_unstable();
        found.dedup();

        for pattern in found {
            used.entry(pattern).or_default().push(Usage {
                id: page.id,
                title: page.title.clone(),
            });
        }
    }

    Ok(used)
}

/// The patterns the blocks use, however deeply they are nested.
fn instances(blocks: Option<&Value>, found: &mut Vec<Uuid>) {
    for block in blocks.and_then(Value::as_array).into_iter().flatten() {
        if block.get("type").and_then(Value::as_str) == Some("pattern")
            && let Some(id) = block
                .pointer("/props/pattern")
                .and_then(Value::as_str)
                .and_then(|id| id.parse::<Uuid>().ok())
        {
            found.push(id);
        }
        instances(block.get("children"), found);
    }
}
