//! The theme document: the site's design tokens. Blocks reference them as `token:group.name`, and they
//! compile to CSS custom properties (`--group-name`). The default theme in `resources/theme.default.json`
//! is also what the admin's previews start from, so the two can't drift.

use std::sync::LazyLock;

use regex::Regex;
use serde_json::{Map, Value};

use crate::blocks::{ContentError, InvalidContent, check_raw_css};

pub const SCHEMA_VERSION: i32 = 1;

const DEFAULT: &str = include_str!("../resources/theme.default.json");

static NAME: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\A[a-z0-9]+(-[a-z0-9]+)*\z").unwrap());
static COLOUR: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(
        r"\A(#[0-9a-fA-F]{3,8}|[a-z]+|(rgb|rgba|hsl|hsla|hwb|lab|lch|oklab|oklch|color)\([0-9a-zA-Z%.,/ \-+]+\))\z",
    )
    .unwrap()
});
static LENGTH: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\A([0-9]+(\.[0-9]+)?)(rem|em|px)\z").unwrap());

const MAX_NAMES: usize = 64;
const MAX_VALUE_LENGTH: usize = 500;

const KEYS: [&str; 12] = [
    "schema_version",
    "schemes",
    "fonts",
    "type",
    "breakpoints",
    "spacing",
    "radius",
    "shadow",
    "gradient",
    "container",
    "duration",
    "easing",
];

/// What the built-in blocks and the page's base styles refer to, so every theme must define them.
const COLOURS: [&str; 7] = [
    "surface",
    "subtle",
    "text",
    "muted",
    "border",
    "primary",
    "primary-foreground",
];
const FONTS: [&str; 3] = ["heading", "body", "mono"];
const TYPE_STEPS: [&str; 6] = ["display", "h1", "h2", "h3", "body", "small"];
const SPACING: [&str; 6] = ["xs", "sm", "md", "lg", "xl", "section"];
const BREAKPOINTS: [&str; 4] = ["sm", "md", "lg", "xl"];

/// The theme a new site starts with, and the one previews use until its theme document has been saved.
pub fn default_content() -> Value {
    serde_json::from_str(DEFAULT).expect("resources/theme.default.json should be valid JSON")
}

/// Checks a theme: every group has the names the built-in blocks rely on, and every value is safe to
/// write into the compiled stylesheet.
pub fn validate(content: &Value) -> Result<(), InvalidContent> {
    let mut check = Check::default();

    match content.as_object() {
        Some(theme) => {
            check.known_keys("", theme);
            check.schemes(theme.get("schemes"));
            check.fonts(theme.get("fonts"));
            check.typography(theme.get("type"));
            check.breakpoints(theme.get("breakpoints"));
            check.group("/spacing", theme.get("spacing"), &SPACING, css_value);
            for group in ["radius", "shadow", "gradient", "container", "duration", "easing"] {
                check.group(&format!("/{group}"), theme.get(group), &[], css_value);
            }
        }
        None => check.add("", "must be an object"),
    }

    check.finish()
}

#[derive(Default)]
struct Check(Vec<ContentError>);

impl Check {
    fn add(&mut self, path: &str, message: impl Into<String>) {
        if self.0.iter().any(|error| error.path == path) {
            return;
        }

        self.0.push(ContentError {
            path: path.to_owned(),
            message: message.into(),
        });
    }

    fn finish(self) -> Result<(), InvalidContent> {
        match self.0.is_empty() {
            true => Ok(()),
            false => Err(InvalidContent { errors: self.0 }),
        }
    }

    fn known_keys(&mut self, path: &str, theme: &Map<String, Value>) {
        for key in theme.keys().filter(|key| !KEYS.contains(&key.as_str())) {
            self.add(&format!("{path}/{key}"), "isn't part of a theme");
        }
    }

    fn object<'a>(&mut self, path: &str, value: Option<&'a Value>) -> Option<&'a Map<String, Value>> {
        match value.and_then(Value::as_object) {
            Some(object) if object.len() <= MAX_NAMES => Some(object),
            Some(_) => {
                self.add(path, format!("may have at most {MAX_NAMES} entries"));
                None
            }
            None => {
                self.add(path, "must be an object");
                None
            }
        }
    }

    /// A group of named values. `required` names must exist, and every name must be lowercase words.
    fn group(
        &mut self,
        path: &str,
        value: Option<&Value>,
        required: &[&str],
        check_value: fn(&Value) -> Result<(), String>,
    ) {
        let Some(values) = self.object(path, value) else {
            return;
        };

        for name in required.iter().filter(|name| !values.contains_key(**name)) {
            self.add(&format!("{path}/{name}"), "is needed: blocks use it");
        }

        for (name, value) in values {
            if !NAME.is_match(name) {
                self.add(
                    &format!("{path}/{name}"),
                    "names use lowercase letters, numbers and dashes",
                );
            } else if let Err(message) = check_value(value) {
                self.add(&format!("{path}/{name}"), message);
            }
        }
    }

    fn schemes(&mut self, value: Option<&Value>) {
        let Some(schemes) = self.object("/schemes", value) else {
            return;
        };

        // JSONB doesn't keep key order, so the default scheme is named rather than first...
        let Some(light) = schemes.get("light").and_then(Value::as_object) else {
            return self.add("/schemes/light", "is needed: it is the default scheme");
        };

        for (name, colours) in schemes {
            let path = format!("/schemes/{name}");
            if !NAME.is_match(name) {
                self.add(&path, "names use lowercase letters, numbers and dashes");
                continue;
            }

            self.group(
                &path,
                Some(colours),
                if name == "light" { &COLOURS } else { &[] },
                colour,
            );

            // Every scheme answers every colour, so a block never loses a colour when the scheme switches...
            if let Some(colours) = colours.as_object() {
                for colour in light.keys().filter(|colour| !colours.contains_key(*colour)) {
                    self.add(&format!("{path}/{colour}"), "is needed: the light scheme has it");
                }
                for colour in colours.keys().filter(|colour| !light.contains_key(*colour)) {
                    self.add(
                        &format!("/schemes/light/{colour}"),
                        format!("is needed: the {name} scheme has it"),
                    );
                }
            }
        }
    }

    fn fonts(&mut self, value: Option<&Value>) {
        self.group("/fonts", value, &FONTS, css_value);
    }

    fn typography(&mut self, value: Option<&Value>) {
        let Some(typography) = self.object("/type", value) else {
            return;
        };

        match typography.get("fluid").and_then(Value::as_object) {
            Some(fluid) => {
                let min = fluid.get("min_vw").and_then(Value::as_f64);
                let max = fluid.get("max_vw").and_then(Value::as_f64);
                match (min, max) {
                    (Some(min), Some(max)) if min >= 200.0 && max > min && max <= 4000.0 => {}
                    _ => self.add(
                        "/type/fluid",
                        "needs min_vw and max_vw, with the largest viewport wider than the smallest (200 to 4000)",
                    ),
                }
            }
            None => self.add("/type/fluid", "must be an object"),
        }

        for (key, least) in [("base", 0.5), ("ratio", 1.0)] {
            let pair: Option<Vec<f64>> = typography
                .get(key)
                .and_then(Value::as_array)
                .filter(|pair| pair.len() == 2)
                .and_then(|pair| pair.iter().map(Value::as_f64).collect());

            match pair {
                Some(pair) if pair.iter().all(|number| (least..=4.0).contains(number)) => {}
                _ => self.add(
                    &format!("/type/{key}"),
                    format!("must be two numbers, for the smallest and largest viewport, between {least} and 4"),
                ),
            }
        }

        match typography.get("steps").and_then(Value::as_object) {
            Some(steps) => {
                for name in TYPE_STEPS.iter().filter(|name| !steps.contains_key(**name)) {
                    self.add(&format!("/type/steps/{name}"), "is needed: blocks use it");
                }
                for (name, step) in steps {
                    let valid = step.as_i64().is_some_and(|step| (-4..=12).contains(&step));
                    if !NAME.is_match(name) {
                        self.add(
                            &format!("/type/steps/{name}"),
                            "names use lowercase letters, numbers and dashes",
                        );
                    } else if !valid {
                        self.add(&format!("/type/steps/{name}"), "must be a whole number from -4 to 12");
                    }
                }
            }
            None => self.add("/type/steps", "must be an object"),
        }

        for key in typography
            .keys()
            .filter(|key| !["fluid", "base", "ratio", "steps"].contains(&key.as_str()))
        {
            self.add(&format!("/type/{key}"), "isn't part of the type scale");
        }
    }

    /// Breakpoints are lengths that grow, since styles at each one build on the one before.
    fn breakpoints(&mut self, value: Option<&Value>) {
        let Some(sizes) = self.object("/breakpoints", value) else {
            return;
        };

        let mut previous = 0.0;
        for name in BREAKPOINTS {
            let Some(size) = sizes.get(name) else {
                self.add(&format!("/breakpoints/{name}"), "is needed");
                continue;
            };

            let pixels = size
                .as_str()
                .and_then(|size| LENGTH.captures(size))
                .and_then(|length| Some((length[1].parse::<f64>().ok()?, length[3].to_owned())))
                .map(|(number, unit)| if unit == "px" { number } else { number * 16.0 });

            match pixels {
                Some(pixels) if pixels > previous => previous = pixels,
                Some(_) => self.add(
                    &format!("/breakpoints/{name}"),
                    "must be wider than the breakpoint before it",
                ),
                None => self.add(&format!("/breakpoints/{name}"), "must be a length in rem, em or px"),
            }
        }

        for name in sizes.keys().filter(|name| !BREAKPOINTS.contains(&name.as_str())) {
            self.add(
                &format!("/breakpoints/{name}"),
                "isn't a breakpoint (sm, md, lg and xl are)",
            );
        }
    }
}

fn colour(value: &Value) -> Result<(), String> {
    let text = value.as_str().ok_or("must be text")?;

    match COLOUR.is_match(text) && text.len() <= 100 && check_raw_css(text).is_ok() {
        true => Ok(()),
        false => Err("must be a colour, such as #4f46e5 or oklch(60% 0.2 270)".into()),
    }
}

fn css_value(value: &Value) -> Result<(), String> {
    let text = value.as_str().ok_or("must be text")?;

    if text.trim().is_empty() {
        return Err("must not be empty".into());
    }

    if text.len() > MAX_VALUE_LENGTH {
        return Err(format!("must be at most {MAX_VALUE_LENGTH} characters"));
    }

    if text.contains("token:") {
        return Err("can't refer to other tokens: use var(--group-name) instead".into());
    }

    check_raw_css(text)
}
