//! The block registry, built at compile time from `resources/blocks.manifest.json`, and validation of
//! document content against it. The TypeScript block definitions are the source of truth; run
//! `npm run blocks:manifest` after changing them.

mod style;
mod validate;

use std::collections::{HashMap, HashSet};
use std::sync::LazyLock;

use serde::Deserialize;

pub use validate::{ContentError, InvalidContent, validate};

/// The version of the content format that new revisions are written in.
pub const SCHEMA_VERSION: i32 = 1;

static REGISTRY: LazyLock<Registry> = LazyLock::new(|| {
    let manifest: Manifest = serde_json::from_str(include_str!("../../resources/blocks.manifest.json"))
        .expect("resources/blocks.manifest.json should match the manifest format");

    Registry::new(manifest)
});

pub fn registry() -> &'static Registry {
    &REGISTRY
}

pub struct Registry {
    blocks: HashMap<String, Block>,
    style: StyleRules,
}

impl Registry {
    fn new(manifest: Manifest) -> Self {
        let blocks = manifest
            .blocks
            .into_iter()
            .map(|block| {
                let props = jsonschema::validator_for(&block.props)
                    .unwrap_or_else(|error| panic!("the `{}` block's props schema is invalid: {error}", block.r#type));

                let definition = Block {
                    children: block.accepts.children,
                    bindings: block.accepts.bindings,
                    effects: block.accepts.effects,
                    variants: block.variants.into_iter().map(|variant| variant.name).collect(),
                    props,
                };

                (block.r#type, definition)
            })
            .collect();

        Self {
            blocks,
            style: StyleRules {
                keys: manifest.style.keys.into_iter().collect(),
                properties: manifest.style.properties.into_iter().collect(),
                unitless: manifest.style.unitless_properties.into_iter().collect(),
                token_groups: manifest.style.token_groups.into_iter().collect(),
            },
        }
    }

    pub fn block(&self, block_type: &str) -> Option<&Block> {
        self.blocks.get(block_type)
    }

    pub fn types(&self) -> impl Iterator<Item = &str> {
        self.blocks.keys().map(String::as_str)
    }
}

pub struct Block {
    children: Children,
    bindings: bool,
    effects: bool,
    variants: Vec<String>,
    props: jsonschema::Validator,
}

#[derive(Clone, Deserialize)]
#[serde(untagged)]
enum Children {
    Any(bool),
    Only(Vec<String>),
}

impl Children {
    fn allows_any(&self) -> bool {
        !matches!(self, Children::Any(false))
    }

    fn allows(&self, block_type: &str) -> bool {
        match self {
            Children::Any(allowed) => *allowed,
            Children::Only(types) => types.iter().any(|allowed| allowed == block_type),
        }
    }
}

struct StyleRules {
    keys: HashSet<String>,
    properties: HashSet<String>,
    unitless: HashSet<String>,
    token_groups: HashSet<String>,
}

#[derive(Deserialize)]
struct Manifest {
    style: StyleManifest,
    blocks: Vec<BlockManifest>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct StyleManifest {
    keys: Vec<String>,
    properties: Vec<String>,
    unitless_properties: Vec<String>,
    token_groups: Vec<String>,
}

#[derive(Deserialize)]
struct BlockManifest {
    r#type: String,
    accepts: Accepts,
    variants: Vec<Variant>,
    props: serde_json::Value,
}

#[derive(Deserialize)]
struct Accepts {
    children: Children,
    bindings: bool,
    effects: bool,
}

#[derive(Deserialize)]
struct Variant {
    name: String,
}
