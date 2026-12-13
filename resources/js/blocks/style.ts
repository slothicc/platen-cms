import {
    breakpoints,
    type StyleKey,
    type StyleObject,
    type StyleRules,
    styleProperties,
    tokenGroups,
    unitlessProperties,
} from './define.ts';

export type Breakpoints = Record<(typeof breakpoints)[number], string>;

export const defaultBreakpoints: Breakpoints = { sm: '40rem', md: '48rem', lg: '64rem', xl: '80rem' };

const allowedProperties = new Set<string>(styleProperties);
const unitless = new Set<string>(unitlessProperties);
const groups = new Set<string>(tokenGroups);
const tokenPattern = /token:([a-z]+)\.([a-z0-9]+(?:-[a-z0-9]+)*)/g;

/**
 * Resolves `token:group.name` references to CSS variables and returns the value, or `null` when it is
 * unsafe or malformed. Mirrors the Rust validator, so unsaved working copies can't break the preview.
 */
export function resolveValue(property: string, value: unknown): string | null {
    if (typeof value === 'number') {
        return Number.isFinite(value) && unitless.has(property) ? String(value) : null;
    }

    if (typeof value !== 'string' || value.trim() === '' || value.length > 500) {
        return null;
    }

    let unknownGroup = false;
    const resolved = value.replace(tokenPattern, (_, group: string, name: string) => {
        unknownGroup ||= !groups.has(group);
        return `var(--${group}-${name})`;
    });

    return !unknownGroup && !resolved.includes('token:') && isSafeCss(resolved) ? resolved : null;
}

export function isSafeCss(value: string) {
    // eslint-disable-next-line no-control-regex
    if (/[;{}<>\\!@\u0000-\u001f\u007f]/.test(value) || /\/\*|url\(|image\(|image-set\(|expression\(/i.test(value)) {
        return false;
    }

    const brackets: string[] = [];
    let quote: string | null = null;

    for (const character of value) {
        if (quote) {
            quote = character === quote ? null : quote;
        } else if (character === '"' || character === "'") {
            quote = character;
        } else if (character === '(' || character === '[') {
            brackets.push(character);
        } else if (character === ')' || character === ']') {
            if (brackets.pop() !== (character === ')' ? '(' : '[')) {
                return false;
            }
        }
    }

    return quote === null && brackets.length === 0;
}

function kebab(property: string) {
    return property.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}

function declarations(rules: StyleRules | undefined) {
    return Object.entries(rules ?? {})
        .filter(([property]) => allowedProperties.has(property))
        .map(([property, value]) => [property, resolveValue(property, value)] as const)
        .filter((entry): entry is readonly [string, string] => entry[1] !== null)
        .map(([property, value]) => `${kebab(property)}:${value}`)
        .join(';');
}

/** Merges style objects key by key; later objects win, property by property. */
export function mergeStyles(...styles: (StyleObject | undefined)[]): StyleObject {
    const merged: StyleObject = {};

    for (const style of styles) {
        for (const [key, rules] of Object.entries(style ?? {}) as [StyleKey, StyleRules][]) {
            merged[key] = { ...merged[key], ...rules };
        }
    }

    return merged;
}

/**
 * Compiles one style object to CSS scoped to `selector`. Breakpoints are mobile-first `min-width` queries;
 * states come after them so a hover style applies at every size.
 */
export function compileStyle(selector: string, style: StyleObject, sizes: Breakpoints = defaultBreakpoints) {
    const rule = (wrap: (body: string) => string, rules: StyleRules | undefined) => {
        const body = declarations(rules);
        return body ? wrap(body) : '';
    };

    return [
        rule((body) => `${selector}{${body}}`, style.base),
        ...breakpoints.map((size) =>
            rule((body) => `@media (min-width:${sizes[size]}){${selector}{${body}}}`, style[size]),
        ),
        rule((body) => `${selector}:hover{${body}}`, style.hover),
        rule((body) => `${selector}:focus-visible{${body}}`, style['focus-visible']),
        rule((body) => `@media (prefers-reduced-motion:reduce){${selector}{${body}}}`, style['reduced-motion']),
    ].join('');
}
