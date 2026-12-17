//! Collection schemas: the fields a content type's records have. A schema is data, written by admins in
//! the schema builder (and later by agents), so it is checked here before it is saved. Record content is
//! checked against its collection's schema in `validate`.

mod validate;

use std::collections::{BTreeMap, HashSet};
use std::sync::LazyLock;

use laravel::db;
use regex::Regex;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use crate::blocks::{ContentError, InvalidContent};
use crate::models::{Collection, Document, DocumentKind};

pub use validate::{RecordReference, validate, validate_fields};

/// The version of the record content format that new revisions are written in.
pub const RECORD_SCHEMA_VERSION: i32 = 1;

static HANDLE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\A[a-z][a-z0-9_]{0,63}\z").unwrap());

/// Names every record already has, so fields can't take them: bindings read `record.title`, `record.slug`...
const RESERVED: [&str; 4] = ["id", "title", "slug", "url"];
const MAX_DEPTH: usize = 3;
const MAX_FIELDS: usize = 100;

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize, db::Json)]
pub struct Schema {
    pub fields: Vec<Field>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Field {
    pub handle: String,
    pub label: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub help: Option<String>,
    #[serde(default)]
    pub required: bool,
    #[serde(flatten)]
    pub kind: FieldKind,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum FieldKind {
    Text {
        #[serde(default)]
        multiline: bool,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        max_length: Option<u32>,
    },
    RichText,
    Number {
        #[serde(default, skip_serializing_if = "Option::is_none")]
        min: Option<f64>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        max: Option<f64>,
        #[serde(default)]
        integer: bool,
    },
    Boolean,
    Date {
        #[serde(default)]
        time: bool,
    },
    Select {
        options: Vec<SelectOption>,
        #[serde(default)]
        multiple: bool,
    },
    Media {
        #[serde(default)]
        multiple: bool,
    },
    Relation {
        collection: String,
        #[serde(default)]
        multiple: bool,
    },
    Repeater {
        fields: Vec<Field>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        min: Option<u32>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        max: Option<u32>,
    },
    Group {
        fields: Vec<Field>,
    },
    Link,
    Json,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct SelectOption {
    pub value: String,
    pub label: String,
}

/// What every record has besides its fields, which bindings reach as `record.title` and so on.
const RECORD_PROPERTIES: [&str; 3] = ["title", "slug", "url"];

impl Schema {
    /// Reads a schema sent as JSON, reporting a shape it can't read as a problem with the whole schema.
    pub fn parse(value: serde_json::Value) -> Result<Schema, InvalidContent> {
        serde_json::from_value(value).map_err(|error| InvalidContent {
            errors: vec![ContentError {
                path: String::new(),
                message: format!("isn't a collection schema: {error}"),
            }],
        })
    }

    /// Checks the schema makes sense: field handles are usable and unique, options exist, relations point at
    /// known collections (`collections` lists their handles) and nesting stays shallow.
    pub fn check(&self, collections: &[String]) -> Result<(), InvalidContent> {
        let mut errors = Vec::new();
        check_fields(&self.fields, "/fields", 1, collections, &mut errors);

        match errors.is_empty() {
            true => Ok(()),
            false => Err(InvalidContent { errors }),
        }
    }

    /// Whether a prop can bind to the field at `path` (the part after `record.`): a field, a field inside a
    /// group, or one of every record's own `title`, `slug` and `url`. Answers why not.
    pub fn bindable(&self, path: &[String]) -> Result<(), String> {
        if let [own] = path
            && RECORD_PROPERTIES.contains(&own.as_str())
        {
            return Ok(());
        }

        let mut fields = &self.fields;
        for (depth, handle) in path.iter().enumerate() {
            let named = path[..=depth].join(".");
            let field = fields
                .iter()
                .find(|field| &field.handle == handle)
                .ok_or_else(|| format!("binds to `{named}`, which isn't a field of the collection"))?;
            let last = depth + 1 == path.len();

            match &field.kind {
                FieldKind::Group { fields: inner } if !last => fields = inner,
                FieldKind::Group { .. } => return Err(format!("binds to the group `{named}`: bind one of its fields")),
                FieldKind::Repeater { .. } => {
                    return Err(format!("binds to `{named}`, a list, which a single prop can't show"));
                }
                _ if !last => return Err(format!("binds inside `{named}`, which has no fields of its own")),
                _ => {}
            }
        }

        Ok(())
    }

    /// A record with every field empty, for a new record's first revision.
    pub fn blank_record() -> serde_json::Value {
        serde_json::json!({ "schema_version": RECORD_SCHEMA_VERSION, "fields": {} })
    }
}

fn check_fields(fields: &[Field], path: &str, depth: usize, collections: &[String], errors: &mut Vec<ContentError>) {
    let mut add = |path: String, message: &str| {
        errors.push(ContentError {
            path,
            message: message.to_owned(),
        })
    };

    if fields.len() > MAX_FIELDS {
        add(path.to_owned(), "may have at most 100 fields");
    }

    let mut handles = HashSet::new();
    let mut nested = Vec::new();

    for (index, field) in fields.iter().enumerate() {
        let at = format!("{path}/{index}");

        if !HANDLE.is_match(&field.handle) {
            add(
                format!("{at}/handle"),
                "must start with a letter and use only lowercase letters, numbers and underscores",
            );
        } else if RESERVED.contains(&field.handle.as_str()) {
            add(format!("{at}/handle"), "is a name every record already has");
        } else if !handles.insert(field.handle.as_str()) {
            add(format!("{at}/handle"), "is used by another field");
        }

        let label = field.label.trim();
        if label.is_empty() || label.chars().count() > 120 {
            add(format!("{at}/label"), "must be 1 to 120 characters");
        }

        if field.help.as_ref().is_some_and(|help| help.chars().count() > 500) {
            add(format!("{at}/help"), "must be at most 500 characters");
        }

        match &field.kind {
            FieldKind::Text {
                max_length: Some(max), ..
            } if !(1..=100_000).contains(max) => {
                add(format!("{at}/max_length"), "must be between 1 and 100000");
            }
            FieldKind::Number {
                min: Some(min),
                max: Some(max),
                ..
            } if min > max => {
                add(format!("{at}/max"), "must be at least the minimum");
            }
            FieldKind::Select { options, .. } => {
                if options.is_empty() {
                    add(format!("{at}/options"), "needs at least one option");
                }
                let mut values = HashSet::new();
                for (option_index, option) in options.iter().enumerate() {
                    let option_at = format!("{at}/options/{option_index}");
                    if option.value.trim().is_empty() || option.value.chars().count() > 100 {
                        add(format!("{option_at}/value"), "must be 1 to 100 characters");
                    } else if !values.insert(option.value.as_str()) {
                        add(format!("{option_at}/value"), "is used by another option");
                    }
                    if option.label.trim().is_empty() {
                        add(format!("{option_at}/label"), "is required");
                    }
                }
            }
            FieldKind::Relation { collection, .. } if !collections.contains(collection) => {
                add(format!("{at}/collection"), "must be an existing collection");
            }
            FieldKind::Repeater {
                fields: children,
                min,
                max,
            } => {
                if min.zip(*max).is_some_and(|(min, max)| min > max) {
                    add(format!("{at}/max"), "must be at least the minimum");
                }
                nested.push((at, children));
            }
            FieldKind::Group { fields: children } => nested.push((at, children)),
            _ => {}
        }
    }

    for (at, children) in nested {
        if depth >= MAX_DEPTH {
            errors.push(ContentError {
                path: format!("{at}/fields"),
                message: format!("groups and repeaters may be nested at most {MAX_DEPTH} deep"),
            });
        } else if children.is_empty() {
            errors.push(ContentError {
                path: format!("{at}/fields"),
                message: "needs at least one field".into(),
            });
        } else {
            check_fields(children, &format!("{at}/fields"), depth + 1, collections, errors);
        }
    }
}

/// The records each relation field can point at, keyed by collection handle, for the forms that fill them in.
pub async fn relation_options(fields: &[Field]) -> laravel::Result<BTreeMap<String, Vec<Value>>> {
    let mut targets = Vec::new();
    collect_targets(fields, &mut targets);

    let mut options = BTreeMap::new();
    for handle in targets {
        let Some(target) = Collection::first_where(Collection::handle.eq(&handle)).await? else {
            continue;
        };
        let records = Document::query()
            .filter(Document::collection_id.eq(target.id) & Document::kind.eq(DocumentKind::Record))
            .order_by(Document::title)
            .get()
            .await?
            .into_iter()
            .map(|record| json!({ "id": record.id, "title": record.title }))
            .collect();
        options.insert(handle, records);
    }

    Ok(options)
}

fn collect_targets(fields: &[Field], targets: &mut Vec<String>) {
    for field in fields {
        match &field.kind {
            FieldKind::Relation { collection, .. } if !targets.contains(collection) => {
                targets.push(collection.clone());
            }
            FieldKind::Repeater { fields, .. } | FieldKind::Group { fields } => collect_targets(fields, targets),
            _ => {}
        }
    }
}
