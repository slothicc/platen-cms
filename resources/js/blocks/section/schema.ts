import { z } from 'zod';

import { defineBlock, tokenName } from '../define.ts';

export const props = z.strictObject({
    scheme: tokenName
        .optional()
        .describe('A colour scheme from the theme, such as "dark". When unset, the section uses the scheme around it.')
        .meta({ title: 'Colour scheme', widget: 'scheme' }),
    background: tokenName
        .optional()
        .describe('A gradient from the theme, painted behind the section.')
        .meta({ widget: 'gradient' }),
});

export type SectionProps = z.output<typeof props>;

export default defineBlock({
    type: 'section',
    name: 'Section',
    category: 'layout',
    version: 1,
    description:
        'A full-width band of the page with its own colour scheme and background, and generous vertical spacing. ' +
        'Pages are a sequence of sections. Put a container inside to keep content at a comfortable width. ' +
        'A section may set `theme` to override some theme tokens, such as another primary colour, for everything inside it.',
    props,
    accepts: { children: true, effects: true, theme: true },
    starter: { children: [{ type: 'container', children: [{ type: 'heading', props: { text: 'Section heading' } }] }] },
    variants: {
        default: { label: 'Default', description: 'The page surface with generous spacing.', style: {} },
        subtle: {
            label: 'Subtle',
            description: 'A softly tinted band that sets a section apart without changing the colour scheme.',
            style: { base: { backgroundColor: 'token:color.subtle' } },
        },
        compact: {
            label: 'Compact',
            description: 'Less vertical spacing, for a band of related content such as logos or a notice.',
            style: { base: { paddingBlock: 'token:spacing.xl' } },
        },
        bordered: {
            label: 'Bordered',
            description: 'A hairline above and below, for a quiet separation between sections.',
            style: {
                base: { borderTop: '1px solid token:color.border', borderBottom: '1px solid token:color.border' },
            },
        },
    },
    style: ({ background }) => ({
        base: {
            paddingBlock: 'token:spacing.section',
            backgroundColor: 'token:color.surface',
            color: 'token:color.text',
            ...(background && { backgroundImage: `token:gradient.${background}` }),
        },
    }),
});
