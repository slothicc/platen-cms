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
        'Pages are a sequence of sections. Put a container inside to keep content at a comfortable width.',
    props,
    accepts: { children: true, effects: true },
    starter: { children: [{ type: 'container', children: [{ type: 'heading', props: { text: 'Section heading' } }] }] },
    style: ({ background }) => ({
        base: {
            paddingBlock: 'token:spacing.section',
            backgroundColor: 'token:color.surface',
            color: 'token:color.text',
            ...(background && { backgroundImage: `token:gradient.${background}` }),
        },
    }),
});
