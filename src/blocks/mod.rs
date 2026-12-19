//! The block registry, built at compile time from `resources/blocks.manifest.json`, and validation of
//! document content against it. The TypeScript block definitions are the source of truth; run
//! `npm run blocks:manifest` after changing them.

mod pattern;
mod style;
mod validate;

use std::collections::{HashMap, HashSet};
use std::sync::LazyLock;

use serde::Deserialize;

pub use pattern::{ID_SEPARATOR, blank_pattern, expand, parameters, validate_pattern};
pub(crate) use style::check_raw_css;
pub use validate::{ContentError, InvalidContent, PropBinding, validate, validate_blocks};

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

/// The parts of a block document that only designers may change: the template, and each block's
/// place, type, variant, style, effects, binding and bound props. Content-mode edits change the other
/// props, meta and fields only.
pub fn layout(content: &serde_json::Value) -> serde_json::Value {
    fn without_props(blocks: Option<&serde_json::Value>) -> serde_json::Value {
        let blocks = blocks
            .and_then(serde_json::Value::as_array)
            .map(Vec::as_slice)
            .unwrap_or_default();

        blocks
            .iter()
            .map(|block| {
                let mut block = block.clone();
                if let Some(block) = block.as_object_mut() {
                    // Which pattern an instance shows is layout; the values it is given are content...
                    let pattern = (block.get("type").and_then(serde_json::Value::as_str) == Some("pattern"))
                        .then(|| block.get("props").and_then(|props| props.get("pattern")).cloned())
                        .flatten();
                    let mut bound: serde_json::Map<_, _> = block
                        .remove("props")
                        .and_then(|props| props.as_object().cloned())
                        .unwrap_or_default()
                        .into_iter()
                        .filter(|(_, value)| validate::is_bound(value))
                        .collect();
                    if let Some(pattern) = pattern {
                        bound.insert("pattern".into(), pattern);
                    }
                    block.insert("bound".into(), bound.into());
                    let children = without_props(block.get("children"));
                    block.insert("children".into(), children);
                }
                block
            })
            .collect()
    }

    serde_json::json!({
        "template": content.get("template"),
        "theme": content.get("theme"),
        "blocks": without_props(content.get("blocks")),
    })
}

pub struct Registry {
    blocks: HashMap<String, Block>,
    style: StyleRules,
    templates: Vec<String>,
    meta: jsonschema::Validator,
    rich_text: jsonschema::Validator,
    link: jsonschema::Validator,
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
                    theme: block.accepts.theme,
                    variants: block.variants.into_iter().map(|variant| variant.name).collect(),
                    props,
                };

                (block.r#type, definition)
            })
            .collect();

        Self {
            blocks,
            templates: manifest
                .page
                .templates
                .into_iter()
                .map(|template| template.name)
                .collect(),
            meta: jsonschema::validator_for(&manifest.page.meta).expect("the page meta schema should be valid"),
            rich_text: jsonschema::validator_for(&manifest.fields.rich_text)
                .expect("the rich text schema should be valid"),
            link: jsonschema::validator_for(&manifest.fields.link).expect("the link schema should be valid"),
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

    /// Rich text as the text block stores it: a ProseMirror document.
    pub fn rich_text(&self) -> &jsonschema::Validator {
        &self.rich_text
    }

    /// A link the site accepts: https://, http://, mailto:, tel:, / or #.
    pub fn link(&self) -> &jsonschema::Validator {
        &self.link
    }
}

pub struct Block {
    children: Children,
    bindings: bool,
    effects: bool,
    theme: bool,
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
    fields: FieldsManifest,
    page: PageManifest,
    blocks: Vec<BlockManifest>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct FieldsManifest {
    rich_text: serde_json::Value,
    link: serde_json::Value,
}

#[derive(Deserialize)]
struct PageManifest {
    templates: Vec<Variant>,
    meta: serde_json::Value,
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
    theme: bool,
}

#[derive(Deserialize)]
struct Variant {
    name: String,
}
