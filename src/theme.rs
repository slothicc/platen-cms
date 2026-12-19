//! The theme document: the site's design tokens. Blocks reference them as `token:group.name`, and they
//! compile to CSS custom properties (`--group-name`). The default theme in `resources/theme.default.json`
//! is also what the admin's previews start from, so the two can't drift.

use std::sync::LazyLock;

use regex::Regex;
use serde_json::{Map, Value};

use crate::blocks::{ContentError, InvalidContent, check_raw_css};

pub const SCHEMA_VERSION: i32 = 3;

const DEFAULT: &str = include_str!("../resources/theme.default.json");

static NAME: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\A[a-z0-9]+(-[a-z0-9]+)*\z").unwrap());
static COLOUR: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(
        r"\A(#[0-9a-fA-F]{3,8}|[a-z]+|(rgb|rgba|hsl|hsla|hwb|lab|lch|oklab|oklch|color)\([0-9a-zA-Z%.,/ \-+]+\))\z",
    )
    .unwrap()
});
static FAMILY: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\A[A-Za-z0-9][A-Za-z0-9 \-]{0,63}\z").unwrap());
static WEIGHT: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\A[1-9]00( [1-9]00)?\z").unwrap());
static LENGTH: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\A([0-9]+(\.[0-9]+)?)(rem|em|px)\z").unwrap());
static OFFSET: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\A-?([0-9]+(\.[0-9]+)?)(rem|em|px|%)\z").unwrap());

const OVERRIDE_KEYS: [&str; 10] = [
    "schemes",
    "fonts",
    "type",
    "spacing",
    "radius",
    "shadow",
    "gradient",
    "container",
    "duration",
    "easing",
];
const MAX_NAMES: usize = 64;
const MAX_VALUE_LENGTH: usize = 500;

const KEYS: [&str; 13] = [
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
    "effects",
];

const TRIGGERS: [&str; 3] = ["in-view", "scroll", "hover"];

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
            check.typography("", theme.get("type"), false);
            check.breakpoints(theme.get("breakpoints"));
            check.group("/spacing", theme.get("spacing"), &SPACING, css_value);
            for group in ["radius", "shadow", "gradient", "container", "duration", "easing"] {
                check.group(&format!("/{group}"), theme.get(group), &[], css_value);
            }
            check.effects(theme);
        }
        None => check.add("", "must be an object"),
    }

    check.finish()
}

/// Checks a partial theme set on a page or a section, which applies to what is inside it. It names only
/// what changes: colours per scheme, fonts as a new fallback stack, the type scale and the other token groups.
/// Breakpoints can't change for part of a page, and font files belong to the site's theme.
pub fn validate_overrides(overrides: &Value, path: &str) -> Vec<ContentError> {
    let mut check = Check::default();

    let Some(object) = overrides.as_object() else {
        check.add(path, "must be an object of token overrides");
        return check.0;
    };

    for key in object.keys().filter(|key| !OVERRIDE_KEYS.contains(&key.as_str())) {
        check.add(&format!("{path}/{key}"), "can't be overridden here");
    }

    if let Some(schemes) = object.get("schemes") {
        let schemes_path = format!("{path}/schemes");
        if let Some(schemes) = check.object(&schemes_path, Some(schemes)) {
            for (name, colours) in schemes {
                let scheme_path = format!("{schemes_path}/{name}");
                if NAME.is_match(name) {
                    check.group(&scheme_path, Some(colours), &[], colour);
                } else {
                    check.add(&scheme_path, "names use lowercase letters, numbers and dashes");
                }
            }
        }
    }

    if let Some(fonts) = object.get("fonts") {
        let fonts_path = format!("{path}/fonts");
        if let Some(fonts) = check.object(&fonts_path, Some(fonts)) {
            for (name, font) in fonts {
                let font_path = format!("{fonts_path}/{name}");
                let stack = font
                    .as_object()
                    .filter(|font| font.len() == 1)
                    .and_then(|font| font.get("stack"));

                match stack {
                    _ if !NAME.is_match(name) => {
                        check.add(&font_path, "names use lowercase letters, numbers and dashes")
                    }
                    Some(stack) => {
                        if let Err(message) = css_value(stack) {
                            check.add(&format!("{font_path}/stack"), message);
                        }
                    }
                    None => check.add(&font_path, "must be an object with just a stack of fallback fonts"),
                }
            }
        }
    }

    if object.contains_key("type") {
        check.typography(path, object.get("type"), true);
    }

    for group in [
        "spacing",
        "radius",
        "shadow",
        "gradient",
        "container",
        "duration",
        "easing",
    ] {
        if let Some(values) = object.get(group) {
            check.group(&format!("{path}/{group}"), Some(values), &[], css_value);
        }
    }

    check.0
}

/// The media library files the theme's fonts use, with where each is in the theme.
pub fn font_files(content: &Value) -> Vec<(String, u64)> {
    let fonts = content.get("fonts").and_then(Value::as_object);

    fonts
        .into_iter()
        .flatten()
        .filter_map(|(name, font)| Some((format!("/fonts/{name}/source"), font.get("source")?.as_u64()?)))
        .collect()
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

    /// A font is a fallback stack, and optionally an uploaded file that the site serves itself as `family`.
    fn fonts(&mut self, value: Option<&Value>) {
        let Some(fonts) = self.object("/fonts", value) else {
            return;
        };

        for name in FONTS.iter().filter(|name| !fonts.contains_key(**name)) {
            self.add(&format!("/fonts/{name}"), "is needed: blocks use it");
        }

        for (name, font) in fonts {
            let path = format!("/fonts/{name}");
            if !NAME.is_match(name) {
                self.add(&path, "names use lowercase letters, numbers and dashes");
                continue;
            }

            let Some(font) = font.as_object() else {
                self.add(&path, "must be an object with a stack, family, source and weight");
                continue;
            };

            match font.get("stack") {
                Some(stack) => {
                    if let Err(message) = css_value(stack) {
                        self.add(&format!("{path}/stack"), message);
                    }
                }
                None => self.add(&format!("{path}/stack"), "is needed"),
            }

            let family = font.get("family").filter(|family| !family.is_null());
            let source = font.get("source").filter(|source| !source.is_null());
            let weight = font.get("weight").filter(|weight| !weight.is_null());

            if family.is_some_and(|family| !family.as_str().is_some_and(|family| FAMILY.is_match(family))) {
                self.add(
                    &format!("{path}/family"),
                    "must be a font name of letters, numbers, spaces and dashes",
                );
            }
            if source.is_some_and(|source| source.as_u64().is_none_or(|id| id == 0)) {
                self.add(&format!("{path}/source"), "must be a font file from the media library");
            }
            if weight.is_some_and(|weight| !weight.as_str().is_some_and(|weight| WEIGHT.is_match(weight))) {
                self.add(
                    &format!("{path}/weight"),
                    "must be a weight such as 400, or a range such as 100 900",
                );
            }

            // A font file needs its name and its weight, and a name or weight alone has no file to describe...
            if source.is_some() && (family.is_none() || weight.is_none()) {
                self.add(&path, "needs a family and a weight with its font file");
            } else if source.is_none() && (family.is_some() || weight.is_some()) {
                self.add(&path, "needs a font file for its family and weight");
            }
        }

        for key in fonts.values().filter_map(Value::as_object).flat_map(Map::keys) {
            if !["stack", "family", "source", "weight"].contains(&key.as_str()) {
                self.add("/fonts", format!("`{key}` isn't part of a font"));
            }
        }
    }

    /// The type scale. An override may leave parts out, since it only changes what it names.
    fn typography(&mut self, base: &str, value: Option<&Value>, partial: bool) {
        let path = format!("{base}/type");
        let Some(typography) = self.object(&path, value) else {
            return;
        };

        match typography.get("fluid").and_then(Value::as_object) {
            Some(fluid) => {
                let min = fluid.get("min_vw").and_then(Value::as_f64);
                let max = fluid.get("max_vw").and_then(Value::as_f64);
                match (min, max) {
                    (Some(min), Some(max)) if min >= 200.0 && max > min && max <= 4000.0 => {}
                    _ => self.add(
                        &format!("{path}/fluid"),
                        "needs min_vw and max_vw, with the largest viewport wider than the smallest (200 to 4000)",
                    ),
                }
            }
            None if partial && !typography.contains_key("fluid") => {}
            None => self.add(&format!("{path}/fluid"), "must be an object"),
        }

        for (key, least) in [("base", 0.5), ("ratio", 1.0)] {
            if partial && !typography.contains_key(key) {
                continue;
            }

            let pair: Option<Vec<f64>> = typography
                .get(key)
                .and_then(Value::as_array)
                .filter(|pair| pair.len() == 2)
                .and_then(|pair| pair.iter().map(Value::as_f64).collect());

            match pair {
                Some(pair) if pair.iter().all(|number| (least..=4.0).contains(number)) => {}
                _ => self.add(
                    &format!("{path}/{key}"),
                    format!("must be two numbers, for the smallest and largest viewport, between {least} and 4"),
                ),
            }
        }

        match typography.get("steps").and_then(Value::as_object) {
            Some(steps) => {
                if !partial {
                    for name in TYPE_STEPS.iter().filter(|name| !steps.contains_key(**name)) {
                        self.add(&format!("{path}/steps/{name}"), "is needed: blocks use it");
                    }
                }
                for (name, step) in steps {
                    let valid = step.as_i64().is_some_and(|step| (-4..=12).contains(&step));
                    if !NAME.is_match(name) {
                        self.add(
                            &format!("{path}/steps/{name}"),
                            "names use lowercase letters, numbers and dashes",
                        );
                    } else if !valid {
                        self.add(&format!("{path}/steps/{name}"), "must be a whole number from -4 to 12");
                    }
                }
            }
            None if partial && !typography.contains_key("steps") => {}
            None => self.add(&format!("{path}/steps"), "must be an object"),
        }

        for key in typography
            .keys()
            .filter(|key| !["fluid", "base", "ratio", "steps"].contains(&key.as_str()))
        {
            self.add(&format!("{path}/{key}"), "isn't part of the type scale");
        }
    }

    /// Breakpoints are lengths that grow, since styles at each one build on the one before.
    /// Effect presets: what a block does when it scrolls into view, as the page scrolls past, or on hover.
    /// Durations, easings and shadows are named, so they stay the theme's tokens.
    fn effects(&mut self, theme: &Map<String, Value>) {
        let Some(effects) = self.object("/effects", theme.get("effects")) else {
            return;
        };
        let named = |group: &str| {
            theme
                .get(group)
                .and_then(Value::as_object)
                .map(|values| values.keys().cloned().collect::<Vec<_>>())
                .unwrap_or_default()
        };
        let (durations, easings, shadows) = (named("duration"), named("easing"), named("shadow"));

        for (name, preset) in effects {
            let path = format!("/effects/{name}");
            let Some(preset) = preset.as_object().filter(|_| NAME.is_match(name)) else {
                self.add(
                    &path,
                    "names use lowercase letters, numbers and dashes, and hold an object",
                );
                continue;
            };

            for key in preset
                .keys()
                .filter(|key| !["trigger", "from", "to", "duration", "easing"].contains(&key.as_str()))
            {
                self.add(&format!("{path}/{key}"), "isn't part of an effect");
            }

            let trigger = preset.get("trigger").and_then(Value::as_str);
            if !trigger.is_some_and(|trigger| TRIGGERS.contains(&trigger)) {
                self.add(&format!("{path}/trigger"), "must be in-view, scroll or hover");
                continue;
            }
            let trigger = trigger.unwrap_or_default();

            // In view and scroll start from somewhere and rest where the block already is; hover moves away from it...
            let (needs, forbids) = match trigger {
                "in-view" => ("from", "to"),
                "hover" => ("to", "from"),
                _ => ("from", ""),
            };
            if !preset.contains_key(needs) {
                self.add(&format!("{path}/{needs}"), format!("is needed for a {trigger} effect"));
            }
            if !forbids.is_empty() && preset.contains_key(forbids) {
                self.add(
                    &format!("{path}/{forbids}"),
                    format!("isn't used by a {trigger} effect"),
                );
            }
            for state in ["from", "to"].into_iter().filter(|state| preset.contains_key(*state)) {
                let shadow = trigger == "hover" && state == "to";
                self.effect_state(
                    &format!("{path}/{state}"),
                    preset.get(state),
                    shadow.then_some(&shadows[..]),
                );
            }

            // A scroll effect follows the scroll position, so it has no duration of its own...
            for (key, names) in [("duration", &durations), ("easing", &easings)] {
                match preset.get(key) {
                    Some(_) if trigger == "scroll" => {
                        self.add(&format!("{path}/{key}"), "isn't used by a scroll effect")
                    }
                    Some(value)
                        if !value
                            .as_str()
                            .is_some_and(|value| names.iter().any(|name| name == value)) =>
                    {
                        self.add(&format!("{path}/{key}"), format!("must name one of the theme's {key}s"))
                    }
                    _ => {}
                }
            }
        }
    }

    /// One end of an effect. `shadows` is the theme's shadow names where a shadow may change, `None` elsewhere.
    fn effect_state(&mut self, path: &str, value: Option<&Value>, shadows: Option<&[String]>) {
        let Some(state) = value.and_then(Value::as_object).filter(|state| !state.is_empty()) else {
            return self.add(path, "must name at least one thing that changes");
        };

        for (key, value) in state {
            let path = format!("{path}/{key}");
            let number = value.as_f64();
            let valid = match key.as_str() {
                "opacity" => number.is_some_and(|number| (0.0..=1.0).contains(&number)),
                "scale" => number.is_some_and(|number| (0.1..=3.0).contains(&number)),
                "rotate" => number.is_some_and(|number| (-360.0..=360.0).contains(&number)),
                "translateX" | "translateY" => value.as_str().is_some_and(|text| OFFSET.is_match(text)),
                "blur" => value.as_str().is_some_and(|text| LENGTH.is_match(text)),
                "shadow" => match (shadows, value.as_str()) {
                    (Some(shadows), Some(name)) => shadows.iter().any(|shadow| shadow == name),
                    _ => false,
                },
                _ => {
                    self.add(&path, "isn't something an effect can change");
                    continue;
                }
            };

            if !valid {
                self.add(
                    &path,
                    match key.as_str() {
                        "opacity" => "must be a number from 0 to 1",
                        "scale" => "must be a number from 0.1 to 3",
                        "rotate" => "must be degrees, from -360 to 360",
                        "blur" => "must be a length, such as 4px",
                        "shadow" => "must name one of the theme's shadows, and only a hover effect changes it",
                        _ => "must be a length or percentage, such as 2rem or 10%",
                    },
                );
            }
        }
    }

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
