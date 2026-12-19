//! Patterns: saved block trees with parameters. A pattern document holds one root block whose props may be
//! `{ "$param": "handle" }`; a `pattern` block on a page names a pattern and gives each parameter a value, and
//! the tree is expanded with those values wherever it is shown. Parameters are collection fields, so their
//! values are checked, and edited, the way a record's are.

use std::collections::HashSet;

use serde_json::{Map, Value, json};

use super::SCHEMA_VERSION;
use super::validate::{ContentError, Errors, InvalidContent, PropBinding, validate_blocks};
use crate::collections::{Field, FieldKind, Schema, validate_fields};

const ENVELOPE_KEYS: [&str; 5] = ["schema_version", "description", "category", "parameters", "defaults"];
const MAX_DESCRIPTION: usize = 500;
const MAX_CATEGORY: usize = 40;
/// An expanded block's id is the instance's id, then `__`, then the pattern block's own id.
pub const ID_SEPARATOR: &str = "__";

/// What an empty pattern starts as: a section to build in.
pub fn blank_pattern() -> Value {
    json!({
        "schema_version": SCHEMA_VERSION,
        "description": "",
        "parameters": [],
        "defaults": {},
        "blocks": [{ "id": "root", "type": "section", "props": {} }],
    })
}

/// A prop value that takes its value from the pattern's instance, such as `{ "$param": "heading" }`.
pub(crate) fn is_param(value: &Value) -> bool {
    value.as_object().is_some_and(|object| object.contains_key("$param"))
}

/// The parameters a pattern declares.
pub fn parameters(content: &Value) -> Result<Schema, InvalidContent> {
    Schema::parse(json!({ "fields": content.get("parameters").cloned().unwrap_or_else(|| json!([])) }))
}

/// Checks a pattern document: its envelope, its parameters and their defaults, and that its blocks are valid
/// when every parameter has a value (its default, or a sample of its kind). Answers the props bound to a
/// page's fields, which the caller checks against the Pages collection.
pub fn validate_pattern(content: &Value) -> Result<Vec<PropBinding>, InvalidContent> {
    let mut errors = Errors::default();
    let Some(object) = content.as_object() else {
        return Err(single("", "must be an object"));
    };

    for key in object
        .keys()
        .filter(|key| !ENVELOPE_KEYS.contains(&key.as_str()) && *key != "blocks")
    {
        errors.add(&format!("/{key}"), "is not a recognised field");
    }
    if object.get("schema_version").and_then(Value::as_i64) != Some(i64::from(SCHEMA_VERSION)) {
        errors.add("/schema_version", format!("must be {SCHEMA_VERSION}"));
    }
    text(object.get("description"), "/description", MAX_DESCRIPTION, &mut errors);
    text(object.get("category"), "/category", MAX_CATEGORY, &mut errors);

    let schema = match parameters(content) {
        Ok(schema) => {
            if let Err(invalid) = schema.check(&[]) {
                for error in invalid.errors {
                    errors.add(&error.path.replacen("/fields", "/parameters", 1), error.message);
                }
            }
            for (index, field) in schema.fields.iter().enumerate() {
                if let Some(reason) = unsupported(field) {
                    errors.add(&format!("/parameters/{index}/type"), reason);
                }
            }
            schema
        }
        Err(invalid) => {
            for error in invalid.errors {
                errors.add("/parameters", error.message);
            }
            Schema::default()
        }
    };

    let defaults = object.get("defaults").cloned().unwrap_or_else(|| json!({}));
    // A default that doesn't fit is reported once, and the blocks are checked without it...
    let defaults = match validate_fields(&schema, &defaults, false) {
        Ok(_) => defaults,
        Err(invalid) => {
            for error in invalid.errors {
                errors.add(&error.path.replacen("/fields", "/defaults", 1), error.message);
            }
            json!({})
        }
    };

    let root = match object.get("blocks") {
        Some(Value::Array(blocks)) if blocks.len() == 1 => Some(&blocks[0]),
        _ => {
            errors.add("/blocks", "must hold exactly one block, which may have children");
            None
        }
    };

    let mut bindings = Vec::new();
    if let Some(root) = root {
        let known: HashSet<&str> = schema.fields.iter().map(|field| field.handle.as_str()).collect();
        walk(root, "/blocks/0", &known, &mut errors);

        // Every parameter gets a value, so the blocks can be checked as they will be used...
        let mut values = Map::new();
        for field in &schema.fields {
            values.insert(
                field.handle.clone(),
                defaults.get(&field.handle).cloned().unwrap_or_else(|| sample(field)),
            );
        }
        match validate_blocks(&[expand(root, "probe", &values)]) {
            Ok(found) => bindings = found,
            Err(invalid) => {
                for error in invalid.errors {
                    errors.add(&error.path, error.message);
                }
            }
        }
    }

    match errors.is_empty() {
        true => Ok(bindings),
        false => Err(InvalidContent {
            errors: errors.into_vec(),
        }),
    }
}

/// The block a pattern instance stands for, with each `$param` prop replaced by the instance's value, or
/// removed when it has none. Its id is the instance's, and its descendants' ids start with it, so the same
/// pattern can appear on a page more than once.
pub fn expand(block: &Value, instance_id: &str, values: &Map<String, Value>) -> Value {
    expand_block(block, instance_id, true, values)
}

fn expand_block(block: &Value, instance_id: &str, root: bool, values: &Map<String, Value>) -> Value {
    let mut block = block.clone();
    let Some(object) = block.as_object_mut() else {
        return block;
    };

    let id = object.get("id").and_then(Value::as_str).unwrap_or_default().to_owned();
    let expanded_id = match root {
        true => instance_id.to_owned(),
        false => format!("{instance_id}{ID_SEPARATOR}{id}").chars().take(64).collect(),
    };
    object.insert("id".into(), expanded_id.into());

    if let Some(props) = object.get_mut("props").and_then(Value::as_object_mut) {
        let params: Vec<(String, Option<String>)> = props
            .iter()
            .filter(|(_, value)| is_param(value))
            .map(|(key, value)| {
                (
                    key.clone(),
                    value.get("$param").and_then(Value::as_str).map(str::to_owned),
                )
            })
            .collect();

        for (key, name) in params {
            match name.and_then(|name| values.get(&name)).filter(|value| !value.is_null()) {
                Some(value) => props.insert(key, value.clone()),
                None => props.remove(&key),
            };
        }
    }

    if let Some(children) = object.get_mut("children").and_then(Value::as_array_mut) {
        for child in children.iter_mut() {
            *child = expand_block(child, instance_id, false, values);
        }
    }

    block
}

/// A value that fits the field, for checking a pattern's blocks before anyone has filled a parameter in.
fn sample(field: &Field) -> Value {
    match &field.kind {
        FieldKind::Text { .. } => json!("Sample"),
        FieldKind::RichText => json!({
            "type": "doc",
            "content": [{ "type": "paragraph", "content": [{ "type": "text", "text": "Sample" }] }],
        }),
        FieldKind::Number { min, .. } => json!(min.unwrap_or(1.0).max(1.0).ceil()),
        FieldKind::Boolean => json!(true),
        FieldKind::Date { time } => json!(if *time { "2026-01-01T09:00" } else { "2026-01-01" }),
        FieldKind::Select { options, .. } => json!(options.first().map(|option| option.value.as_str())),
        FieldKind::Media { .. } => json!(1),
        FieldKind::Link => json!("/"),
        _ => Value::Null,
    }
}

/// Parameters hold one simple value that a prop can take.
fn unsupported(field: &Field) -> Option<&'static str> {
    match &field.kind {
        FieldKind::Relation { .. } | FieldKind::Repeater { .. } | FieldKind::Group { .. } | FieldKind::Json => {
            Some("can't be a parameter: use text, rich text, a number, a switch, a date, a choice, media or a link")
        }
        FieldKind::Select { multiple: true, .. } | FieldKind::Media { multiple: true, .. } => {
            Some("can't hold several values: a prop takes one")
        }
        _ => None,
    }
}

/// Patterns don't nest and don't set anchors, since a pattern can be used twice on a page. Every `$param`
/// names a parameter and stands alone as the prop's value.
fn walk(block: &Value, path: &str, known: &HashSet<&str>, errors: &mut Errors) {
    let Some(object) = block.as_object() else {
        return;
    };

    if object.get("type").and_then(Value::as_str) == Some("pattern") {
        errors.add(&format!("{path}/type"), "a pattern can't contain another pattern");
    }
    if object.contains_key("anchor") {
        errors.add(
            &format!("{path}/anchor"),
            "patterns can't set anchors, since they can be used more than once",
        );
    }

    for (key, value) in object.get("props").and_then(Value::as_object).into_iter().flatten() {
        if !is_param(value) {
            continue;
        }
        let name = value
            .as_object()
            .filter(|object| object.len() == 1)
            .and_then(|object| object.get("$param"))
            .and_then(Value::as_str);
        let at = format!("{path}/props/{key}");

        match name {
            Some(name) if known.contains(name) => {}
            Some(name) => errors.add(&at, format!("uses `{name}`, which isn't a parameter of this pattern")),
            None => errors.add(&at, "must be `{ \"$param\": \"handle\" }`, naming a parameter"),
        }
    }

    for (index, child) in object
        .get("children")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
        .enumerate()
    {
        walk(child, &format!("{path}/children/{index}"), known, errors);
    }
}

fn text(value: Option<&Value>, path: &str, max: usize, errors: &mut Errors) {
    match value {
        None => {}
        Some(Value::String(text)) if text.chars().count() <= max => {}
        Some(Value::String(_)) => errors.add(path, format!("must be at most {max} characters")),
        Some(_) => errors.add(path, "must be text"),
    }
}

fn single(path: &str, message: &str) -> InvalidContent {
    InvalidContent {
        errors: vec![ContentError {
            path: path.to_owned(),
            message: message.to_owned(),
        }],
    }
}
