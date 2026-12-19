use std::collections::HashMap;

use laravel::db::{self, col};
use laravel::str::Uuid;
use serde::Serialize;
use serde_json::{Value, json};

use crate::models::{Document, DocumentKind, Revision};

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
