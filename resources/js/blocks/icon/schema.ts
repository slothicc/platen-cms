import { z } from 'zod';

import { defineBlock, tokenName } from '../define.ts';

export const props = z.strictObject({
    name: tokenName
        .describe('A Lucide icon name, such as "arrow-right" or "sparkles".')
        .meta({ title: 'Icon', widget: 'icon' }),
    label: z
        .string()
        .max(120)
        .optional()
        .describe('What the icon means, for screen readers. Leave empty when it is decorative.'),
});

export type IconProps = z.output<typeof props>;

export default defineBlock({
    type: 'icon',
    name: 'Icon',
    category: 'element',
    version: 1,
    description: 'A line icon from the Lucide set. It takes the text colour; size it with width and height.',
    props,
    styles: ['colour', 'spacing', 'size', 'border', 'effects'],
    accepts: { effects: true },
    starter: { props: { name: 'star' } },
    style: () => ({ base: { display: 'inline-block', width: '1.5em', height: '1.5em', flexShrink: 0 } }),
});
