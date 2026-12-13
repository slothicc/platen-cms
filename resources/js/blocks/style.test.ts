import { describe, expect, test } from 'vite-plus/test';

import { compileStyle, mergeStyles, resolveValue } from './style.ts';

describe('resolveValue', () => {
    test('turns token references into CSS variables', () => {
        expect(resolveValue('padding', 'token:spacing.sm token:spacing.lg')).toBe(
            'var(--spacing-sm) var(--spacing-lg)',
        );
        expect(resolveValue('border', '1px solid token:color.primary-foreground')).toBe(
            '1px solid var(--color-primary-foreground)',
        );
    });

    test('allows bare numbers only on unitless properties', () => {
        expect(resolveValue('zIndex', -1)).toBe('-1');
        expect(resolveValue('width', 10)).toBeNull();
    });

    test.each([
        'red; background: blue',
        'red}body{display:none',
        'url(https://evil.example)',
        'calc(1px + (2px)',
        "'unterminated",
        'red !important',
        'token:colour.primary',
        'token:spacing',
        '',
    ])('rejects %j', (value) => {
        expect(resolveValue('color', value)).toBeNull();
    });
});

test('later styles win property by property', () => {
    expect(
        mergeStyles({ base: { color: 'red', gap: '1rem' }, md: { gap: '2rem' } }, undefined, {
            base: { color: 'blue' },
        }),
    ).toEqual({ base: { color: 'blue', gap: '1rem' }, md: { gap: '2rem' } });
});

test('compiles breakpoints mobile-first and states after them', () => {
    const css = compileStyle('[data-block="b1"]', {
        hover: { transform: 'translateY(-4px)' },
        md: { gridColumn: '1 / span 7' },
        base: { paddingBlock: 'token:spacing.lg', fontWeight: 700, content: 'nope', color: 'red;' },
        'reduced-motion': { transform: 'none' },
        lg: {},
    } as never);

    expect(css).toBe(
        '[data-block="b1"]{padding-block:var(--spacing-lg);font-weight:700}' +
            '@media (min-width:48rem){[data-block="b1"]{grid-column:1 / span 7}}' +
            '[data-block="b1"]:hover{transform:translateY(-4px)}' +
            '@media (prefers-reduced-motion:reduce){[data-block="b1"]{transform:none}}',
    );
});
