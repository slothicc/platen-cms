import { expect, test } from 'vitest';

import {
    defaultTokens,
    fontFaceCss,
    overrideCss,
    resolvedTokens,
    tailwindThemeCss,
    type Tokens,
    tokensCss,
} from './tokens.ts';

const withTokens = (change: (tokens: Tokens) => void) => {
    const tokens = structuredClone(defaultTokens);
    change(tokens);
    return tokens;
};

test('the default scheme is the root and others switch by attribute', () => {
    const css = tokensCss(defaultTokens);

    expect(css).toContain(':root{--color-surface:#ffffff;');
    expect(css).toContain('[data-scheme="dark"]{--color-surface:#0b1020;');
    expect(css).toContain('--spacing-section:clamp(4rem, 10vw, 9rem);');
});

test('type steps compile to fluid sizes', () => {
    const { type } = resolvedTokens(defaultTokens);

    expect(type.body).toBe('clamp(1rem, 0.9583rem + 0.1852vw, 1.125rem)');
    expect(Object.keys(type)).toEqual(Object.keys(defaultTokens.type.steps));
});

test('changed tokens change the stylesheet', () => {
    const css = tokensCss(withTokens((tokens) => void (tokens.schemes.light!.primary = '#0f766e')));

    expect(css).toContain('--color-primary:#0f766e;');
    expect(css).not.toContain('--color-primary:#4f46e5;:root');
});

test('unfinished values that could break out of the stylesheet are left out', () => {
    const css = tokensCss(
        withTokens((tokens) => {
            tokens.schemes.light!.text = 'red;}body{display:none';
            tokens.radius.sm = 'url(https://example.com/x.png)';
            tokens.shadow['Big One'] = '0 0 1px black';
        }),
    );

    expect(css).not.toContain('display:none');
    expect(css).not.toContain('url(');
    expect(css).not.toContain('Big One');
    expect(css).toContain('--radius-md:0.5rem;');
});

test('code blocks get utilities from the theme and nothing else', async () => {
    const { compile } = await import('tailwindcss');
    const tokens = withTokens((tokens) => void (tokens.schemes.light!.primary = '#0f766e'));
    const css = (await compile(`${tailwindThemeCss(tokens)}@tailwind utilities;`)).build([
        'bg-primary',
        'p-md',
        'text-h1',
        'rounded-lg',
        'shadow-card',
        'max-w-narrow',
        'bg-red-500',
    ]);

    expect(css).toContain('background-color: var(--color-primary)');
    expect(css).toContain('--color-primary: #0f766e');
    expect(css).toContain('padding: var(--spacing-md)');
    expect(css).toContain('font-size: var(--text-h1)');
    expect(css).toContain('border-radius: var(--radius-lg)');
    expect(css).toContain('max-width: var(--container-narrow)');
    expect(css).not.toContain('red-500');
});

const uploaded = (tokens: Tokens) => {
    tokens.fonts.heading = { stack: 'serif', family: 'Fraunces', source: 12, weight: '100 900' };
};

test('a font with a file leads with its own family and gets a font-face', () => {
    const tokens = withTokens(uploaded);

    expect(resolvedTokens(tokens).font.heading).toBe('"Fraunces", serif');
    expect(tokensCss(tokens)).toContain('--font-heading:"Fraunces", serif;');
    expect(fontFaceCss(tokens, { 12: '/storage/media/fraunces.woff2' })).toBe(
        '@font-face{font-family:"Fraunces";src:url("/storage/media/fraunces.woff2");font-weight:100 900;font-display:swap}',
    );
});

test('fonts without a known file fall back to their stack', () => {
    const tokens = withTokens(uploaded);

    expect(fontFaceCss(tokens, {})).toBe('');
    expect(fontFaceCss(defaultTokens, { 12: '/x.woff2' })).toBe('');
    expect(resolvedTokens(defaultTokens).font.body).toBe(defaultTokens.fonts.body.stack);
});

test('urls and names that could break out of the font-face are not used', () => {
    const tokens = withTokens(uploaded);

    expect(fontFaceCss(tokens, { 12: '/a.woff2");}body{display:none;/*' })).not.toContain('"}body');
    tokens.fonts.heading!.family = 'Fraunces";}body{display:none';
    expect(fontFaceCss(tokens, { 12: '/a.woff2' })).toBe('');
    expect(resolvedTokens(tokens).font.heading).toBe('serif');
});

test('overrides scope the changed tokens to a selector', () => {
    const css = overrideCss('[data-block="promo"]', {
        spacing: { section: '3rem' },
        fonts: { heading: { stack: 'Georgia, serif' } },
        radius: { 'extra-large': '3rem' },
    });

    expect(css).toBe(
        '[data-block="promo"]{--font-heading:Georgia, serif;--spacing-section:3rem;--radius-extra-large:3rem;}',
    );
    expect(overrideCss('.pb-root', undefined)).toBe('');
    expect(overrideCss('.pb-root', {})).toBe('');
});

test('a type scale override works the sizes out again from the merged scale', () => {
    const css = overrideCss('.pb-root', { type: { ratio: [1.25, 1.5], steps: { h1: 7 } } });

    expect(css).toContain('--type-h1:clamp(');
    expect(css).toContain('--type-body:clamp(1rem,');
    expect(css).not.toContain('--type-display:clamp(1.2');
});

test('colour overrides follow the scheme and leave the site colour elsewhere', () => {
    const css = overrideCss('[data-block="promo"]', { schemes: { light: { primary: '#0f766e' } } });

    expect(css).toContain('[data-block="promo"]{--color-primary:#0f766e;');
    // The dark scheme keeps the site's own primary rather than the light override leaking into it...
    expect(css).toContain(
        '[data-block="promo"][data-scheme="dark"],[data-block="promo"] [data-scheme="dark"],[data-scheme="dark"] [data-block="promo"]{--color-primary:#818cf8;',
    );

    const dark = overrideCss('.pb-root', { schemes: { dark: { primary: '#2dd4bf' } } });
    expect(dark).toContain('.pb-root{--color-primary:#4f46e5;');
    expect(dark).toContain('{--color-primary:#2dd4bf;');
});

test('tokens built from colours are declared again where the colours change', () => {
    const css = overrideCss('.pb-root', { schemes: { light: { primary: '#0f766e' } } });

    expect(css).toContain('--gradient-aurora:linear-gradient(120deg, var(--color-primary), #ec4899);');
    expect(overrideCss('.pb-root', { spacing: { md: '2rem' } })).not.toContain('--gradient');
    expect(
        overrideCss('.pb-root', {
            schemes: { light: { primary: '#0f766e' } },
            gradient: { aurora: 'linear-gradient(red, blue)' },
        }),
    ).toContain('--gradient-aurora:linear-gradient(red, blue);');
});

test('unsafe override values and names are left out', () => {
    const css = overrideCss('.pb-root', {
        spacing: { md: '1rem;}body{display:none', 'Bad Name': '1rem', sm: '2rem' },
        schemes: { 'dark"]{x:y': { primary: '#000' } },
    });

    expect(css).not.toContain('display:none');
    expect(css).not.toContain('Bad Name');
    expect(css).not.toContain('x:y');
    expect(css).toContain('--spacing-sm:2rem;');
});
