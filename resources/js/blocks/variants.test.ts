import { describe, expect, it } from 'vitest';

import type { StyleObject } from './define.ts';
import { blockDefinitions } from './registry.ts';
import { resolveValue } from './style.ts';
import { defaultTokens, resolvedTokens } from './tokens.ts';

const tokens = resolvedTokens(defaultTokens);
const tokenReference = /token:([a-z]+)\.([a-z0-9]+(?:-[a-z0-9]+)*)/g;
// A variant restyles from the theme, so it never carries a colour of its own...
const rawColour = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(/i;

/** Every value in a style object, with the property it is for. */
function values(style: StyleObject | undefined) {
    return Object.entries(style ?? {}).flatMap(([key, rules]) =>
        Object.entries(rules ?? {}).map(([property, value]) => ({ key, property, value })),
    );
}

function problems(style: StyleObject | undefined) {
    const found: string[] = [];

    for (const { key, property, value } of values(style)) {
        const label = `${key}.${property}`;

        if (resolveValue(property, value) === null) {
            found.push(`${label}: isn't a value the style compiler accepts`);
        }

        if (typeof value === 'string') {
            if (rawColour.test(value)) {
                found.push(`${label}: uses a raw colour, use a token`);
            }

            for (const [, group, name] of value.matchAll(tokenReference)) {
                if (!(group! in tokens) || !(name! in tokens[group!]!)) {
                    found.push(`${label}: token:${group}.${name} isn't in the default theme`);
                }
            }
        }
    }

    return found;
}

describe('block styles are backed by tokens', () => {
    for (const definition of blockDefinitions) {
        it(`${definition.type}: the intrinsic style only uses tokens the theme has`, () => {
            const parsed = definition.props.safeParse(definition.starter?.props ?? {});
            const style = parsed.success ? definition.style?.(parsed.data) : undefined;

            expect(problems(style)).toEqual([]);
        });

        for (const [name, variant] of Object.entries(definition.variants ?? {})) {
            it(`${definition.type}: the ${name} variant only uses tokens the theme has`, () => {
                expect(variant.label.trim()).not.toBe('');
                expect(name).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
                expect(problems(variant.style)).toEqual([]);
            });
        }
    }

    it('gives every variant a description, since the variant list is what an LLM chooses from', () => {
        const missing = blockDefinitions.flatMap((definition) =>
            Object.entries(definition.variants ?? {})
                .filter(([, variant]) => !variant.description?.trim())
                .map(([name]) => `${definition.type}.${name}`),
        );

        expect(missing).toEqual([]);
    });

    it('lets the first variant of each block leave its intrinsic style alone', () => {
        const restyled = blockDefinitions
            .filter((definition) => Object.keys(definition.variants ?? {}).length > 0)
            .filter((definition) => {
                const [first] = Object.values(definition.variants ?? {});
                return definition.type !== 'button' && values(first?.style).length > 0;
            })
            .map((definition) => definition.type);

        expect(restyled).toEqual([]);
    });
});
