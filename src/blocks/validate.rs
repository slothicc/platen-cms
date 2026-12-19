use std::collections::HashSet;
use std::sync::LazyLock;

use jsonschema::error::ValidationErrorKind;
use laravel::errors::Status;
use regex::Regex;
use serde::Serialize;
use serde_json::{Map, Value, json};

use super::style::escape;
use super::{Children, Registry, SCHEMA_VERSION, registry, style};
use crate::theme;

static NAME: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\A[a-z0-9]+(-[a-z0-9]+)*\z").unwrap());
static BLOCK_ID: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\A[A-Za-z0-9_-]{1,64}\z").unwrap());
static ANCHOR: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\A[a-z][a-z0-9]*(-[a-z0-9]+)*\z").unwrap());
static BIND: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\Arecord(\.[a-z][a-z0-9_]{0,63}){1,4}\z").unwrap());

const MAX_DEPTH: usize = 24;
const ENVELOPE_KEYS: [&str; 6] = ["schema_version", "template", "theme", "meta", "fields", "blocks"];
const BLOCK_KEYS: [&str; 10] = [
    "id", "type", "props", "variant", "anchor", "style", "theme", "children", "binding", "effects",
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
    pub(super) fn is_empty(&self) -> bool {
        self.0.is_empty()
    }

    pub(super) fn into_vec(self) -> Vec<ContentError> {
        self.0
    }

    pub(super) fn add(&mut self, path: &str, message: impl Into<String>) {
        self.0.push(ContentError {
            path: path.to_owned(),
            message: message.into(),
        });
    }
}

/// A prop bound with `{ "$bind": "record.field" }` to a value of the document's own record, such as one of
/// a page's fields, and the field path after `record`. Whether the document has such a field is checked
/// against its collection by the caller: block validation itself stays synchronous.
#[derive(Debug, PartialEq, Eq)]
pub struct PropBinding {
    pub path: String,
    pub field: Vec<String>,
}

/// A prop value that binds to record data, such as `{ "$bind": "record.name" }`.
pub(crate) fn is_bound(value: &Value) -> bool {
    value.as_object().is_some_and(|object| object.contains_key("$bind"))
}

/// Checks a block document (a page, pattern or region) against the block registry: its envelope, every
/// block's type, props, variant and style, which blocks may nest, and that block IDs and anchors are unique.
/// A page's `fields` are checked against its collection by the caller. Answers the props bound to them.
pub fn validate(content: &Value) -> Result<Vec<PropBinding>, InvalidContent> {
    let mut errors = Errors::default();
    let mut validator = Validator {
        registry: registry(),
        ids: HashSet::new(),
        anchors: HashSet::new(),
        bindings: Vec::new(),
        errors: &mut errors,
    };
    validator.document(content);
    let bindings = validator.bindings;

    match errors.0.is_empty() {
        true => Ok(bindings),
        false => Err(InvalidContent { errors: errors.0 }),
    }
}

/// Checks a list of blocks on their own, such as the blocks a pattern stands for: every block's type, props,
/// variant and style, nesting and unique ids. Answers the props bound to a record's fields.
pub fn validate_blocks(blocks: &[Value]) -> Result<Vec<PropBinding>, InvalidContent> {
    let mut errors = Errors::default();
    let mut validator = Validator {
        registry: registry(),
        ids: HashSet::new(),
        anchors: HashSet::new(),
        bindings: Vec::new(),
        errors: &mut errors,
    };
    validator.blocks(blocks, "/blocks", &Children::Any(true), 0);
    let bindings = validator.bindings;

    match errors.0.is_empty() {
        true => Ok(bindings),
        false => Err(InvalidContent { errors: errors.0 }),
    }
}

struct Validator<'a> {
    registry: &'a Registry,
    ids: HashSet<String>,
    anchors: HashSet<String>,
    bindings: Vec<PropBinding>,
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

        if let Some(theme) = content.get("theme") {
            self.overrides(theme, "/theme");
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

        if content.get("fields").is_some_and(|fields| !fields.is_object()) {
            self.errors.add("/fields", "must be an object of field values");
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

        // Bound props take their value from a record, so only the rest are checked against the schema...
        let mut props = block.get("props").cloned().unwrap_or_else(|| json!({}));
        let bound: Vec<(String, Value)> = match props.as_object_mut() {
            Some(props) => {
                let keys: Vec<String> = props
                    .iter()
                    .filter(|(_, value)| is_bound(value))
                    .map(|(key, _)| key.clone())
                    .collect();
                keys.into_iter()
                    .filter_map(|key| props.remove(&key).map(|value| (key, value)))
                    .collect()
            }
            None => Vec::new(),
        };
        for error in definition.props.iter_errors(&props) {
            if let ValidationErrorKind::Required { property } = error.kind()
                && bound.iter().any(|(key, _)| property.as_str() == Some(key))
            {
                continue;
            }
            self.errors.add(
                &format!("{path}/props{}", error.instance_path().as_str()),
                error.to_string(),
            );
        }
        for (key, value) in &bound {
            self.prop_binding(value, &format!("{path}/props/{}", escape(key)));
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

        if let Some(theme) = block.get("theme") {
            if definition.theme {
                self.overrides(theme, &format!("{path}/theme"));
            } else {
                self.errors.add(
                    &format!("{path}/theme"),
                    format!("`{block_type}` blocks can't override the theme"),
                );
            }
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

    fn overrides(&mut self, overrides: &Value, path: &str) {
        for error in theme::validate_overrides(overrides, path) {
            self.errors.add(&error.path, error.message);
        }
    }

    fn prop_binding(&mut self, value: &Value, path: &str) {
        let reference = value
            .as_object()
            .filter(|object| object.len() == 1)
            .and_then(|object| object.get("$bind"))
            .and_then(Value::as_str)
            .filter(|reference| BIND.is_match(reference));
        let Some(reference) = reference else {
            return self.errors.add(
                path,
                "must bind with `{ \"$bind\": \"record.field\" }`, naming a field of the record",
            );
        };

        self.bindings.push(PropBinding {
            path: path.to_owned(),
            field: reference.split('.').skip(1).map(str::to_owned).collect(),
        });
    }

    fn unknown_keys(&mut self, object: &Map<String, Value>, known: &[&str], path: &str) {
        for key in object.keys().filter(|key| !known.contains(&key.as_str())) {
            self.errors
                .add(&format!("{path}/{}", escape(key)), "is not a recognised field");
        }
    }
}
