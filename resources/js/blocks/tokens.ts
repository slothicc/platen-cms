/**
 * The default design tokens and the CSS every rendered page starts from. The theme document (Phase 4)
 * replaces these defaults; until then, previews use them.
 */

export type Tokens = {
    schemes: Record<string, Record<string, string>>;
    fonts: Record<string, string>;
    type: { fluid: { minViewport: number; maxViewport: number }; base: [number, number]; ratio: [number, number] };
    typeSteps: Record<string, number>;
    spacing: Record<string, string>;
    radius: Record<string, string>;
    shadow: Record<string, string>;
    gradient: Record<string, string>;
    container: Record<string, string>;
    duration: Record<string, string>;
    easing: Record<string, string>;
};

export const defaultTokens: Tokens = {
    schemes: {
        light: {
            surface: '#ffffff',
            subtle: '#f4f5f8',
            text: '#0f172a',
            muted: '#64748b',
            border: '#e2e8f0',
            primary: '#4f46e5',
            'primary-foreground': '#ffffff',
        },
        dark: {
            surface: '#0b1020',
            subtle: '#151b2e',
            text: '#e2e8f0',
            muted: '#94a3b8',
            border: '#263047',
            primary: '#818cf8',
            'primary-foreground': '#0b1020',
        },
    },
    fonts: {
        heading: 'ui-serif, Georgia, Cambria, "Times New Roman", serif',
        body: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
        mono: 'ui-monospace, SFMono-Regular, Menlo, monospace',
    },
    type: { fluid: { minViewport: 360, maxViewport: 1440 }, base: [1, 1.125], ratio: [1.2, 1.333] },
    typeSteps: { display: 6, h1: 5, h2: 4, h3: 3, body: 0, small: -1 },
    spacing: { xs: '0.5rem', sm: '1rem', md: '1.5rem', lg: '3rem', xl: '5rem', section: 'clamp(4rem, 10vw, 9rem)' },
    radius: { sm: '0.25rem', md: '0.5rem', lg: '1.5rem', pill: '999px' },
    shadow: { card: '0 1px 3px rgb(0 0 0 / 0.1)', float: '0 20px 50px -12px rgb(0 0 0 / 0.35)' },
    gradient: { aurora: 'linear-gradient(120deg, var(--color-primary), #ec4899)' },
    container: { narrow: '42rem', default: '72rem', wide: '90rem' },
    duration: { fast: '150ms', slow: '600ms' },
    easing: { out: 'cubic-bezier(.16,1,.3,1)' },
};

const round = (value: number) => Number(value.toFixed(4));

/** A type size that grows smoothly from the smallest to the largest viewport, using `clamp()`. */
export function fluidSize(step: number, tokens: Tokens['type']) {
    const min = tokens.base[0] * tokens.ratio[0] ** step;
    const max = tokens.base[1] * tokens.ratio[1] ** step;
    const minViewport = tokens.fluid.minViewport / 16;
    const maxViewport = tokens.fluid.maxViewport / 16;
    const slope = (max - min) / (maxViewport - minViewport);
    const intercept = min - slope * minViewport;

    return `clamp(${round(min)}rem, ${round(intercept)}rem + ${round(slope * 100)}vw, ${round(max)}rem)`;
}

function variables(group: string, values: Record<string, string>) {
    return Object.entries(values).map(([name, value]) => `--${group}-${name}:${value};`);
}

/** Tokens as CSS custom properties. The first scheme is the default; `data-scheme` switches it for a subtree. */
export function tokensCss(tokens: Tokens = defaultTokens) {
    const [defaultScheme] = Object.values(tokens.schemes);
    const typeSizes = Object.fromEntries(
        Object.entries(tokens.typeSteps).map(([name, step]) => [name, fluidSize(step, tokens.type)]),
    );

    const root = [
        ...variables('color', defaultScheme),
        ...variables('font', tokens.fonts),
        ...variables('type', typeSizes),
        ...variables('spacing', tokens.spacing),
        ...variables('radius', tokens.radius),
        ...variables('shadow', tokens.shadow),
        ...variables('gradient', tokens.gradient),
        ...variables('container', tokens.container),
        ...variables('duration', tokens.duration),
        ...variables('easing', tokens.easing),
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
