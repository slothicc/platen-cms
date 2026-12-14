use std::collections::HashSet;
use std::sync::LazyLock;

use laravel::errors::Status;
use regex::Regex;
use serde::Serialize;
use serde_json::{Map, Value, json};

use super::style::escape;
use super::{Children, Registry, SCHEMA_VERSION, registry, style};

static NAME: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\A[a-z0-9]+(-[a-z0-9]+)*\z").unwrap());
static BLOCK_ID: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\A[A-Za-z0-9_-]{1,64}\z").unwrap());
static ANCHOR: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\A[a-z][a-z0-9]*(-[a-z0-9]+)*\z").unwrap());

const MAX_DEPTH: usize = 24;
const ENVELOPE_KEYS: [&str; 4] = ["schema_version", "template", "meta", "blocks"];
const BLOCK_KEYS: [&str; 9] = [
    "id", "type", "props", "variant", "anchor", "style", "children", "binding", "effects",
];

/// One problem with a document's content, located by a JSON Pointer such as `/blocks/0/props/level`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct ContentError {
    pub path: String,
    pub message: String,
}

#[derive(Debug, thiserror::Error, Status)]
#[error("The content isn't valid: {}", summary(.errors))]
#[status(422)]
pub struct InvalidContent {
    pub errors: Vec<ContentError>,
}

fn summary(errors: &[ContentError]) -> String {
    let first = errors
        .first()
        .map_or_else(String::new, |error| format!("{} {}", error.path, error.message));

    match errors.len() {
        0 | 1 => first,
        count => format!("{first} (and {} more)", count - 1),
    }
}

#[derive(Default)]
pub(super) struct Errors(Vec<ContentError>);

impl Errors {
    pub(super) fn add(&mut self, path: &str, message: impl Into<String>) {
        self.0.push(ContentError {
            path: path.to_owned(),
            message: message.into(),
        });
    }
}

/// Checks a block document (a page, pattern or region) against the block registry: its envelope, every
/// block's type, props, variant and style, which blocks may nest, and that block IDs and anchors are unique.
pub fn validate(content: &Value) -> Result<(), InvalidContent> {
    let mut errors = Errors::default();
    Validator {
        registry: registry(),
        ids: HashSet::new(),
        anchors: HashSet::new(),
        errors: &mut errors,
    }
    .document(content);

    match errors.0.is_empty() {
        true => Ok(()),
        false => Err(InvalidContent { errors: errors.0 }),
    }
}

struct Validator<'a> {
    registry: &'a Registry,
    ids: HashSet<String>,
    anchors: HashSet<String>,
    errors: &'a mut Errors,
}

impl Validator<'_> {
    fn document(&mut self, content: &Value) {
        let Some(content) = content.as_object() else {
            return self.errors.add("", "must be an object");
        };

        self.unknown_keys(content, &ENVELOPE_KEYS, "");

        if content.get("schema_version").and_then(Value::as_i64) != Some(i64::from(SCHEMA_VERSION)) {
            self.errors.add("/schema_version", format!("must be {SCHEMA_VERSION}"));
        }

        let templates = &self.registry.templates;
        let template = content.get("template").and_then(Value::as_str);
        if !template.is_some_and(|name| templates.iter().any(|known| known == name)) {
            self.errors
                .add("/template", format!("must be one of: {}", templates.join(", ")));
        }

        match content.get("meta") {
            Some(meta) => {
                for error in self.registry.meta.iter_errors(meta) {
                    self.errors
                        .add(&format!("/meta{}", error.instance_path().as_str()), error.to_string());
                }
            }
            None => self.errors.add("/meta", "is required"),
        }

        match content.get("blocks") {
            Some(Value::Array(blocks)) => self.blocks(blocks, "/blocks", &Children::Any(true), 0),
            _ => self.errors.add("/blocks", "must be a list of blocks"),
        }
    }

    fn blocks(&mut self, blocks: &[Value], path: &str, allowed: &Children, depth: usize) {
        if depth >= MAX_DEPTH {
            return self
                .errors
                .add(path, format!("blocks may be nested at most {MAX_DEPTH} deep"));
        }

        for (index, block) in blocks.iter().enumerate() {
            self.block(block, &format!("{path}/{index}"), allowed, depth);
        }
    }

    fn block(&mut self, block: &Value, path: &str, allowed: &Children, depth: usize) {
        let Some(block) = block.as_object() else {
            return self.errors.add(path, "must be a block object");
        };

        self.unknown_keys(block, &BLOCK_KEYS, path);

        match block.get("id").and_then(Value::as_str) {
            Some(id) if !BLOCK_ID.is_match(id) => {
                self.errors.add(
                    &format!("{path}/id"),
                    "must be 1–64 letters, numbers, dashes or underscores",
                );
            }
            Some(id) if !self.ids.insert(id.to_owned()) => {
                self.errors
                    .add(&format!("{path}/id"), format!("`{id}` is used by another block"));
            }
            Some(_) => {}
            None => self.errors.add(&format!("{path}/id"), "is required"),
        }

        let Some(block_type) = block.get("type").and_then(Value::as_str) else {
            return self.errors.add(&format!("{path}/type"), "is required");
        };

        let registry = self.registry;
        let Some(definition) = registry.block(block_type) else {
            let mut known: Vec<_> = registry.types().collect();
            known.sort_unstable();
            return self.errors.add(
                &format!("{path}/type"),
                format!("`{block_type}` is not a block type. Known types: {}", known.join(", ")),
            );
        };

        if !allowed.allows(block_type) {
            self.errors.add(
                &format!("{path}/type"),
                format!("a `{block_type}` block isn't allowed here"),
            );
        }

        let props = block.get("props").cloned().unwrap_or_else(|| json!({}));
        for error in definition.props.iter_errors(&props) {
            self.errors.add(
                &format!("{path}/props{}", error.instance_path().as_str()),
                error.to_string(),
            );
        }

        if let Some(variant) = block.get("variant") {
            match variant.as_str() {
                Some(name) if definition.variants.iter().any(|known| known == name) => {}
                _ if definition.variants.is_empty() => {
                    self.errors
                        .add(&format!("{path}/variant"), format!("`{block_type}` has no variants"));
                }
                _ => self.errors.add(
                    &format!("{path}/variant"),
                    format!("must be one of: {}", definition.variants.join(", ")),
                ),
            }
        }

        match block.get("anchor").map(|anchor| anchor.as_str()) {
            Some(Some(anchor)) if anchor.len() > 64 || !ANCHOR.is_match(anchor) => {
                self.errors.add(
                    &format!("{path}/anchor"),
                    "must be up to 64 lowercase letters, numbers and single dashes, starting with a letter",
                );
            }
            Some(Some(anchor)) if !self.anchors.insert(anchor.to_owned()) => {
                self.errors.add(
                    &format!("{path}/anchor"),
                    format!("`{anchor}` is the anchor of another block"),
                );
            }
            Some(None) => self.errors.add(&format!("{path}/anchor"), "must be text"),
            _ => {}
        }

        if let Some(style) = block.get("style") {
            style::validate(&registry.style, style, &format!("{path}/style"), self.errors);
        }

        if block.contains_key("binding") && !definition.bindings {
            self.errors.add(
                &format!("{path}/binding"),
                format!("`{block_type}` blocks can't be bound to data"),
            );
        }

        if let Some(effects) = block.get("effects") {
            let names = effects.as_array().filter(|effects| {
                effects
                    .iter()
                    .all(|effect| effect.as_str().is_some_and(|name| NAME.is_match(name)))
            });

            if !definition.effects {
                self.errors.add(
                    &format!("{path}/effects"),
                    format!("`{block_type}` blocks don't take effects"),
                );
            } else if names.is_none() {
                self.errors
                    .add(&format!("{path}/effects"), "must be a list of effect names");
            }
        }

        match block.get("children") {
            Some(Value::Array(children)) if definition.children.allows_any() => {
                self.blocks(children, &format!("{path}/children"), &definition.children, depth + 1);
            }
            Some(Value::Array(children)) if children.is_empty() => {}
            Some(Value::Array(_)) => {
                self.errors.add(
                    &format!("{path}/children"),
                    format!("`{block_type}` blocks can't contain other blocks"),
                );
            }
            Some(_) => self.errors.add(&format!("{path}/children"), "must be a list of blocks"),
            None => {}
        }
    }

    fn unknown_keys(&mut self, object: &Map<String, Value>, known: &[&str], path: &str) {
        for key in object.keys().filter(|key| !known.contains(&key.as_str())) {
            self.errors
                .add(&format!("{path}/{}", escape(key)), "is not a recognised field");
        }
    }
}
