use laravel::validation::InvalidInput;

use crate::blocks::InvalidContent;

/// Shows content problems on a form, under `field` and the problem's path: `/blocks/0/props/level` with
/// `content` becomes `content.blocks.0.props.level`.
pub fn keyed(field: &str, invalid: &InvalidContent) -> InvalidInput {
    let mut errors = InvalidInput::new();

    for problem in &invalid.errors {
        let path = problem.path.trim_start_matches('/').replace('/', ".");
        let key = match path.is_empty() {
            true => field.to_owned(),
            false => format!("{field}.{path}"),
        };
        errors.add(key, sentence(&problem.message));
    }

    errors
}

/// Validators word problems as fragments ("must be a number"); forms show them as sentences.
fn sentence(message: &str) -> String {
    let message = match message.starts_with("is ") {
        true => format!("this field {message}"),
        false => message.to_owned(),
    };
    let mut chars = message.chars();
    let mut sentence: String = match chars.next() {
        Some(first) => first.to_uppercase().chain(chars).collect(),
        None => return String::new(),
    };
    if !sentence.ends_with(['.', '?', '!']) {
        sentence.push('.');
    }

    sentence
}
