import defaultTheme from '../../theme.default.json';

import { isSafeCss } from './style.ts';

/** Design tokens as stored in the theme document, and the CSS that every rendered page starts from. */

export type Tokens = {
    schema_version: number;
    schemes: Record<string, Record<string, string>>;
    fonts: Record<string, string>;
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

/** Each group's tokens with the value they compile to, such as a type step as its `clamp()` size. */
export function resolvedTokens(tokens: Tokens): Record<string, Record<string, string>> {
    return {
        color: tokens.schemes.light ?? {},
        font: tokens.fonts,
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
