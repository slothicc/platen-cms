import { expect, test } from 'vitest';

import { defaultTokens, resolvedTokens, type Tokens, tokensCss } from './tokens.ts';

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
