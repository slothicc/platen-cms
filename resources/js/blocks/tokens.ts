import defaultTheme from '../../theme.default.json';

import type { EffectPreset } from './effects.ts';
import { isSafeCss } from './style.ts';

/** Design tokens as stored in the theme document, and the CSS that every rendered page starts from. */

/** A fallback stack, and optionally a font file from the media library that the site serves as `family`. */
export type FontToken = { stack: string; family: string | null; source: number | null; weight: string | null };

export type Tokens = {
    schema_version: number;
    schemes: Record<string, Record<string, string>>;
    fonts: Record<string, FontToken>;
    type: {
        fluid: { min_vw: number; max_vw: number };
        base: [number, number];
        ratio: [number, number];
        steps: Record<string, number>;
    };
    breakpoints: Record<'sm' | 'md' | 'lg' | 'xl', string>;
    spacing: Record<string, string>;
    radius: Record<string, string>;
    shadow: Record<string, string>;
    gradient: Record<string, string>;
    container: Record<string, string>;
    duration: Record<string, string>;
    easing: Record<string, string>;
    effects: Record<string, EffectPreset>;
};

/** The theme a new site starts from. Rust embeds the same file, so the two agree. */
export const defaultTokens = defaultTheme as unknown as Tokens;

const round = (value: number) => Number(value.toFixed(4));

/** A type size that grows smoothly from the smallest to the largest viewport, using `clamp()`. */
export function fluidSize(step: number, tokens: Omit<Tokens['type'], 'steps'>) {
    const min = tokens.base[0] * tokens.ratio[0] ** step;
    const max = tokens.base[1] * tokens.ratio[1] ** step;
    const minViewport = tokens.fluid.min_vw / 16;
    const maxViewport = tokens.fluid.max_vw / 16;
    const slope = (max - min) / (maxViewport - minViewport);
    const intercept = min - slope * minViewport;

    return `clamp(${round(min)}rem, ${round(intercept)}rem + ${round(slope * 100)}vw, ${round(max)}rem)`;
}

const namePattern = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Unsaved tokens may be mid-edit, so anything that could break out of its declaration is left out. */
function variables(group: string, values: Record<string, string>) {
    return Object.entries(values)
        .filter(([name, value]) => namePattern.test(name) && typeof value === 'string' && isSafeCss(value))
        .map(([name, value]) => `--${group}-${name}:${value};`);
}

const familyPattern = /^[A-Za-z0-9][A-Za-z0-9 -]{0,63}$/;
const weightPattern = /^[1-9]00( [1-9]00)?$/;

/** The font as CSS lists it: its own file's family first when it has one, then the fallbacks. */
export function fontStack(font: FontToken) {
    return font.source !== null && font.family && familyPattern.test(font.family)
        ? `"${font.family}", ${font.stack}`
        : font.stack;
}

/**
 * `@font-face` rules for the theme's own font files. `files` maps a media id to its URL; fonts whose file
 * isn't known are left out, so an unsaved or removed file falls back to its stack.
 */
export function fontFaceCss(tokens: Tokens, files: Record<number, string | undefined>) {
    return Object.values(tokens.fonts)
        .flatMap((font) => {
            const url = font.source === null ? undefined : files[font.source];
            const valid =
                url && font.family && familyPattern.test(font.family) && weightPattern.test(font.weight ?? '');

            return valid
                ? [
                      `@font-face{font-family:"${font.family}";src:url("${url.replace(/["\\\n\r]/g, encodeURIComponent)}");` +
                          `font-weight:${font.weight};font-display:swap}`,
                  ]
                : [];
        })
        .join('');
}

/** Each group's tokens with the value they compile to, such as a type step as its `clamp()` size. */
export function resolvedTokens(tokens: Tokens): Record<string, Record<string, string>> {
    return {
        color: tokens.schemes.light ?? {},
        font: Object.fromEntries(Object.entries(tokens.fonts).map(([name, font]) => [name, fontStack(font)])),
        type: Object.fromEntries(
            Object.entries(tokens.type.steps).map(([name, step]) => [name, fluidSize(step, tokens.type)]),
        ),
        spacing: tokens.spacing,
        radius: tokens.radius,
        shadow: tokens.shadow,
        gradient: tokens.gradient,
        container: tokens.container,
        duration: tokens.duration,
        easing: tokens.easing,
    };
}

/** Tokens as CSS custom properties. The light scheme is the default; `data-scheme` switches it for a subtree. */
export function tokensCss(tokens: Tokens = defaultTokens) {
    const groups = resolvedTokens(tokens);

    const root = [
        ...variables('color', groups.color),
        ...Object.entries(groups)
            .filter(([group]) => group !== 'color')
            .flatMap(([group, values]) => variables(group, values)),
    ].join('');

    const schemes = Object.entries(tokens.schemes)
        .map(([name, colours]) => `[data-scheme="${name}"]{${variables('color', colours).join('')}}`)
        .join('');

    return `:root{${root}}${schemes}`;
}

/** A partial theme set on a page or a section. It names only what changes for what is inside it. */
export type ThemeOverrides = {
    schemes?: Record<string, Record<string, string>>;
    fonts?: Record<string, { stack: string }>;
    type?: Partial<Tokens['type']>;
    spacing?: Record<string, string>;
    radius?: Record<string, string>;
    shadow?: Record<string, string>;
    gradient?: Record<string, string>;
    container?: Record<string, string>;
    duration?: Record<string, string>;
    easing?: Record<string, string>;
};

const overridableGroups = ['spacing', 'radius', 'shadow', 'gradient', 'container', 'duration', 'easing'] as const;

/** Whether a token's value reads other tokens, so it has to be worked out again where they change. */
const dependsOnVariables = (value: string) => value.includes('var(--');

/**
 * Scoped CSS that applies a page's or section's overrides to everything inside `selector`. Colours follow
 * the scheme in force: an override for `dark` applies where the dark scheme does, and colours it leaves out
 * keep the site's. Tokens built from colours, such as gradients, are declared again in the scope so they
 * pick up the overridden colours.
 */
export function overrideCss(selector: string, overrides: ThemeOverrides | undefined, tokens: Tokens = defaultTokens) {
    if (!overrides || typeof overrides !== 'object') {
        return '';
    }

    const merged: Tokens = {
        ...tokens,
        type: {
            ...tokens.type,
            ...overrides.type,
            steps: { ...tokens.type.steps, ...overrides.type?.steps },
        },
        ...Object.fromEntries(overridableGroups.map((group) => [group, { ...tokens[group], ...overrides[group] }])),
    };
    const groups = resolvedTokens(merged);
    const own = (group: (typeof overridableGroups)[number]) => overrides[group] ?? {};

    const plain = [
        ...Object.entries(overrides.fonts ?? {}).flatMap(([name, font]) => variables('font', { [name]: font.stack })),
        ...(overrides.type ? variables('type', groups.type) : []),
        ...overridableGroups.flatMap((group) => variables(group, own(group))),
    ];

    const overridden = new Set(Object.values(overrides.schemes ?? {}).flatMap((colours) => Object.keys(colours)));
    const dependents =
        overridden.size === 0
            ? []
            : overridableGroups.flatMap((group) =>
                  variables(
                      group,
                      Object.fromEntries(
                          Object.entries(merged[group]).filter(
                              ([name, value]) => dependsOnVariables(value) && !(name in own(group)),
                          ),
                      ),
                  ),
              );

    const colours = (scheme: string) =>
        variables(
            'color',
            Object.fromEntries(
                [...overridden].flatMap((name) => {
                    const value =
                        overrides.schemes?.[scheme]?.[name] ??
                        tokens.schemes[scheme]?.[name] ??
                        tokens.schemes.light?.[name];
                    return value === undefined ? [] : [[name, value]];
                }),
            ),
        );

    const rules = [`${selector}{${[...plain, ...colours('light'), ...dependents].join('')}}`];

    if (overridden.size > 0) {
        const schemes = new Set([...Object.keys(tokens.schemes), ...Object.keys(overrides.schemes ?? {})]);
        for (const scheme of [...schemes].filter((name) => name !== 'light' && namePattern.test(name))) {
            const where = `[data-scheme="${scheme}"]`;
            // The scope may carry the scheme itself, sit inside it, or hold a block that switches to it...
            rules.push(
                `${selector}${where},${selector} ${where},${where} ${selector}{${[...colours(scheme), ...dependents].join('')}}`,
            );
        }
    }

    return rules.filter((rule) => !rule.endsWith('{}')).join('');
}

/**
 * The tokens as a Tailwind v4 `@theme` block, so a code block's utilities (`bg-primary`, `p-md`, `text-h1`,
 * `rounded-lg`) draw on the site's tokens and nothing else: Tailwind's own palette and scales are cleared.
 * Colours take their light-scheme value here; a scheme's override from `tokensCss` still wins at runtime,
 * because utilities read the variable. Durations and gradients have no Tailwind namespace: use
 * `duration-(--duration-fast)` and `bg-(image:--gradient-aurora)`.
 */
export function tailwindThemeCss(tokens: Tokens = defaultTokens) {
    const groups = resolvedTokens(tokens);
    const namespaces: [string, Record<string, string>][] = [
        ['color', groups.color],
        ['font', groups.font],
        ['text', groups.type],
        ['spacing', groups.spacing],
        ['radius', groups.radius],
        ['shadow', groups.shadow],
        ['container', groups.container],
        ['breakpoint', tokens.breakpoints],
        ['ease', groups.easing],
    ];

    const reset = namespaces
        .filter(([namespace]) => namespace !== 'spacing')
        .map(([namespace]) => `--${namespace}-*:initial;`);

    return `@theme{${[...reset, ...namespaces.flatMap(([namespace, values]) => variables(namespace, values))].join('')}}`;
}

/** Styles for the parts inside blocks, which style objects don't reach. Every rule is scoped to `.pb-root`. */
export const baseCss = [
    '.pb-root{margin:0;background:var(--color-surface);color:var(--color-text);font-family:var(--font-body);',
    'font-size:var(--type-body);line-height:1.6;overflow-x:clip;-webkit-font-smoothing:antialiased}',
    '.pb-root *,.pb-root *::before,.pb-root *::after{box-sizing:border-box}',
    '.pb-root img,.pb-root svg,.pb-root iframe{display:block;max-width:100%}',
    '.pb-layer>*{grid-area:1/1}',
    '.pb-text>*,.pb-text p{margin:0}.pb-text>*+*{margin-top:.75em}.pb-text li+li{margin-top:.25em}',
    '.pb-text ul,.pb-text ol{padding-left:1.25em}',
    '.pb-text a{color:var(--color-primary)}.pb-text code{font-family:var(--font-mono);font-size:.9em}',
    '.pb-media img,.pb-media video{width:100%;height:100%;object-fit:cover}',
    '.pb-media[data-fit="contain"] img,.pb-media[data-fit="contain"] video{object-fit:contain}',
    '.pb-media figcaption{margin-top:.5em;font-size:var(--type-small);color:var(--color-muted)}',
    '.pb-placeholder{display:grid;place-items:center;min-height:10rem;height:100%;padding:1rem;',
    'border:1px dashed var(--color-border);background:var(--color-subtle);color:var(--color-muted);',
    'font-size:var(--type-small);text-align:center}',
    '.pb-icon svg,.pb-shape svg{width:100%;height:100%}',
    '.pb-embed iframe{width:100%;height:100%;border:0}',
].join('');
