use std::sync::LazyLock;

use laravel::str::Uuid;
use laravel::time::civil;
use regex::Regex;
use serde_json::{Map, Value};

use super::{Field, FieldKind, RECORD_SCHEMA_VERSION, Schema};
use crate::blocks::{ContentError, InvalidContent, registry};

static DATE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\A\d{4}-\d{2}-\d{2}\z").unwrap());
static DATE_TIME: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"\A\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?\z").unwrap());

const ENVELOPE_KEYS: [&str; 2] = ["schema_version", "fields"];
const MAX_TEXT: usize = 100_000;

/// A relation value: a record that must exist in the named collection.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct RecordReference {
    pub path: String,
    pub collection: String,
    pub id: Uuid,
}

/// Checks a record's content against its collection's schema. Relations are only checked for shape here;
/// the references it returns still have to be found in the database.
pub fn validate(schema: &Schema, content: &Value) -> Result<Vec<RecordReference>, InvalidContent> {
    let mut checker = Checker::default();
    checker.envelope(schema, content);

    match checker.errors.is_empty() {
        true => Ok(checker.references),
        false => Err(InvalidContent { errors: checker.errors }),
    }
}

/// Checks the field values a page keeps in its content against the Pages collection's schema. A new page
/// starts with none, so `required` is off until its first saved version.
pub fn validate_fields(
    schema: &Schema,
    values: &Value,
    required: bool,
) -> Result<Vec<RecordReference>, InvalidContent> {
    let mut checker = Checker {
        optional: !required,
        ..Checker::default()
    };
    match values.as_object() {
        Some(values) => checker.fields(&schema.fields, values, "/fields"),
        None => checker.add("/fields", "must be an object of field values"),
    }

    match checker.errors.is_empty() {
        true => Ok(checker.references),
        false => Err(InvalidContent { errors: checker.errors }),
    }
}

#[derive(Default)]
struct Checker {
    errors: Vec<ContentError>,
    references: Vec<RecordReference>,
    /// Lets required fields be left empty.
    optional: bool,
}

impl Checker {
    fn add(&mut self, path: &str, message: impl Into<String>) {
        self.errors.push(ContentError {
            path: path.to_owned(),
            message: message.into(),
        });
    }

    fn envelope(&mut self, schema: &Schema, content: &Value) {
        let Some(content) = content.as_object() else {
            return self.add("", "must be an object");
        };

        for key in content.keys().filter(|key| !ENVELOPE_KEYS.contains(&key.as_str())) {
            self.add(&format!("/{key}"), "is not a recognised field");
        }

        if content.get("schema_version").and_then(Value::as_i64) != Some(i64::from(RECORD_SCHEMA_VERSION)) {
            self.add("/schema_version", format!("must be {RECORD_SCHEMA_VERSION}"));
        }

        match content.get("fields") {
            Some(Value::Object(values)) => self.fields(&schema.fields, values, "/fields"),
            _ => self.add("/fields", "must be an object of field values"),
        }
    }

    fn fields(&mut self, fields: &[Field], values: &Map<String, Value>, path: &str) {
        for key in values
            .keys()
            .filter(|key| !fields.iter().any(|field| &field.handle == *key))
        {
            self.add(&format!("{path}/{key}"), "is not a field of this collection");
        }

        for field in fields {
            let at = format!("{path}/{}", field.handle);

            match values.get(&field.handle) {
                None | Some(Value::Null) => {
                    if field.required && !self.optional {
                        self.add(&at, "is required");
                    }
                }
                Some(Value::Array(items)) if items.is_empty() && takes_several(&field.kind) => {
                    if field.required && !self.optional {
                        self.add(&at, "is required");
                    }
                }
                Some(value) => self.value(field, value, &at),
            }
        }
    }

    fn value(&mut self, field: &Field, value: &Value, path: &str) {
        match &field.kind {
            FieldKind::Text { multiline, max_length } => {
                let Some(text) = value.as_str() else {
                    return self.add(path, "must be text");
                };
                let length = text.chars().count();
                let max = max_length.map_or(MAX_TEXT, |max| max as usize);

                if field.required && !self.optional && text.trim().is_empty() {
                    self.add(path, "is required");
                } else if length > max {
                    self.add(path, format!("must be at most {max} characters"));
                } else if !multiline && text.contains('\n') {
                    self.add(path, "must be a single line");
                }
            }
            FieldKind::RichText => {
                if let Some(error) = registry().rich_text().iter_errors(value).next() {
                    let at = format!("{path}{}", error.instance_path().as_str());
                    self.add(&at, error.to_string());
                }
            }
            FieldKind::Number { min, max, integer } => {
                let Some(number) = value.as_f64() else {
                    return self.add(path, "must be a number");
                };

                if *integer && number.fract() != 0.0 {
                    self.add(path, "must be a whole number");
                } else if min.is_some_and(|min| number < min) {
                    self.add(path, format!("must be at least {}", min.unwrap_or_default()));
                } else if max.is_some_and(|max| number > max) {
                    self.add(path, format!("must be at most {}", max.unwrap_or_default()));
                }
            }
            FieldKind::Boolean => {
                if !value.is_boolean() {
                    self.add(path, "must be true or false");
                }
            }
            FieldKind::Date { time } => {
                // The parsers accept a date where a date-time is expected and the reverse, so check the shape too...
                let valid = value.as_str().is_some_and(|text| match time {
                    true => DATE_TIME.is_match(text) && text.parse::<civil::DateTime>().is_ok(),
                    false => DATE.is_match(text) && text.parse::<civil::Date>().is_ok(),
                });

                if !valid {
                    let format = if *time { "2026-12-14T09:30" } else { "2026-12-14" };
                    self.add(path, format!("must be a date like {format}"));
                }
            }
            FieldKind::Select { options, multiple } => {
                let known = |value: &Value| {
                    value
                        .as_str()
                        .is_some_and(|value| options.iter().any(|option| option.value == value))
                };

                self.one_or_many(*multiple, value, path, |checker, value, at| {
                    if !known(value) {
                        let values: Vec<_> = options.iter().map(|option| option.value.as_str()).collect();
                        checker.add(at, format!("must be one of: {}", values.join(", ")));
                    }
                });
            }
            FieldKind::Media { multiple } => {
                self.one_or_many(*multiple, value, path, |checker, value, at| {
                    if !value.as_u64().is_some_and(|id| id > 0) {
                        checker.add(at, "must be a media item");
                    }
                });
            }
            FieldKind::Relation { collection, multiple } => {
                self.one_or_many(*multiple, value, path, |checker, value, at| {
                    match value.as_str().and_then(|id| id.parse::<Uuid>().ok()) {
                        Some(id) => checker.references.push(RecordReference {
                            path: at.to_owned(),
                            collection: collection.clone(),
                            id,
                        }),
                        None => checker.add(at, "must be a record"),
                    }
                });
            }
            FieldKind::Repeater { fields, min, max } => {
                let Some(items) = value.as_array() else {
                    return self.add(path, "must be a list");
                };

                if field.required && !self.optional && items.is_empty() {
                    self.add(path, "needs at least one item");
                }
                if min.is_some_and(|min| items.len() < min as usize) {
                    self.add(path, format!("needs at least {} items", min.unwrap_or_default()));
                }
                if max.is_some_and(|max| items.len() > max as usize) {
                    self.add(path, format!("may have at most {} items", max.unwrap_or_default()));
                }

                for (index, item) in items.iter().enumerate() {
                    let at = format!("{path}/{index}");
                    match item.as_object() {
                        Some(values) => self.fields(fields, values, &at),
                        None => self.add(&at, "must be an object of field values"),
                    }
                }
            }
            FieldKind::Group { fields } => match value.as_object() {
                Some(values) => self.fields(fields, values, path),
                None => self.add(path, "must be an object of field values"),
            },
            FieldKind::Link => {
                if let Some(error) = registry().link().iter_errors(value).next() {
                    self.add(path, error.to_string());
                }
            }
            FieldKind::Json => {}
        }
    }

    /// Checks a single value, or each value of a list when the field takes several.
    fn one_or_many(&mut self, multiple: bool, value: &Value, path: &str, check: impl Fn(&mut Self, &Value, &str)) {
        if !multiple {
            return check(self, value, path);
        }

        let Some(values) = value.as_array() else {
            return self.add(path, "must be a list");
        };

        for (index, value) in values.iter().enumerate() {
            if values[..index].contains(value) {
                self.add(&format!("{path}/{index}"), "is already in the list");
            } else {
                check(self, value, &format!("{path}/{index}"));
            }
        }
    }
}

/// Fields whose value may be a list, where an empty list means nothing has been chosen.
fn takes_several(kind: &FieldKind) -> bool {
    matches!(
        kind,
        FieldKind::Select { multiple: true, .. }
            | FieldKind::Media { multiple: true }
            | FieldKind::Relation { multiple: true, .. }
    )
}
