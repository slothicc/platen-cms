use std::sync::LazyLock;

use regex::Regex;
use serde_json::{Map, Value};

use super::StyleRules;
use super::validate::Errors;

static TOKEN: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"token:([a-z]+)\.([a-z0-9]+(?:-[a-z0-9]+)*)").unwrap());

const MAX_VALUE_LENGTH: usize = 500;

/// Checks a block's style object: known breakpoints and states, allowlisted properties, known token
/// groups, and raw values that can't break out of their declaration in the compiled stylesheet.
pub(super) fn validate(rules: &StyleRules, style: &Value, path: &str, errors: &mut Errors) {
    let Some(style) = style.as_object() else {
        return errors.add(path, "must be an object of breakpoints and states");
    };

    for (key, declarations) in style {
        let path = format!("{path}/{}", escape(key));

        if !rules.keys.contains(key) {
            errors.add(&path, format!("`{key}` is not a breakpoint or state"));
            continue;
        }

        match declarations.as_object() {
            Some(declarations) => validate_declarations(rules, declarations, &path, errors),
            None => errors.add(&path, "must be an object of CSS properties"),
        }
    }
}

fn validate_declarations(rules: &StyleRules, declarations: &Map<String, Value>, path: &str, errors: &mut Errors) {
    for (property, value) in declarations {
        let path = format!("{path}/{}", escape(property));

        if !rules.properties.contains(property) {
            errors.add(&path, format!("`{property}` is not an allowed style property"));
            continue;
        }

        match value {
            Value::Number(number) if number.as_f64().is_some_and(f64::is_finite) => {
                if !rules.unitless.contains(property) {
                    errors.add(&path, "needs a unit, so write it as text (such as \"2rem\")");
                }
            }
            Value::String(value) => {
                if let Err(message) = check_value(rules, value) {
                    errors.add(&path, message);
                }
            }
            _ => errors.add(&path, "must be text or a number"),
        }
    }
}

fn check_value(rules: &StyleRules, value: &str) -> Result<(), String> {
    if value.trim().is_empty() {
        return Err("must not be empty".into());
    }

    if value.len() > MAX_VALUE_LENGTH {
        return Err(format!("must be at most {MAX_VALUE_LENGTH} characters"));
    }

    for token in TOKEN.captures_iter(value) {
        if !rules.token_groups.contains(&token[1]) {
            return Err(format!("`{}` is not a token group", &token[1]));
        }
    }

    let resolved = TOKEN.replace_all(value, "var(--$1-$2)");

    if resolved.contains("token:") {
        return Err("token references look like token:group.name".into());
    }

    check_raw_css(&resolved)
}

/// Raw values are compiled into `property: value;`, so they must not be able to end the declaration or
/// rule, open a new one, load anything, or leave a bracket or string open for the next declaration.
pub(super) fn check_raw_css(value: &str) -> Result<(), String> {
    if let Some(character) = value
        .chars()
        .find(|character| matches!(character, ';' | '{' | '}' | '<' | '>' | '\\' | '!' | '@') || character.is_control())
    {
        return Err(format!("may not contain `{}`", character.escape_debug()));
    }

    let lower = value.to_ascii_lowercase();
    for forbidden in ["/*", "url(", "image(", "image-set(", "expression("] {
        if lower.contains(forbidden) {
            return Err(format!("may not contain `{forbidden}`"));
        }
    }

    let mut brackets = Vec::new();
    let mut quote = None;

    for character in value.chars() {
        match (quote, character) {
            (Some(open), _) if character == open => quote = None,
            (Some(_), _) => {}
            (None, '"' | '\'') => quote = Some(character),
            (None, '(' | '[') => brackets.push(character),
            (None, ')' | ']') => {
                let opening = if character == ')' { '(' } else { '[' };
                if brackets.pop() != Some(opening) {
                    return Err(format!("has an unmatched `{character}`"));
                }
            }
            _ => {}
        }
    }

    if quote.is_some() {
        return Err("has an unclosed quote".into());
    }

    if !brackets.is_empty() {
        return Err("has an unclosed bracket".into());
    }

    Ok(())
}

pub(super) fn escape(segment: &str) -> String {
    segment.replace('~', "~0").replace('/', "~1")
}
