import { z } from 'zod';

import { defineBlock } from '../define.ts';

export const props = z.strictObject({});

export type DividerProps = z.output<typeof props>;

export default defineBlock({
    type: 'divider',
    name: 'Divider',
    category: 'layout',
    version: 1,
    description: 'A thin horizontal rule that separates content.',
    props,
    styles: ['spacing', 'size', 'border', 'effects'],
    variants: {
        default: { label: 'Default', description: 'A hairline in the border colour.', style: {} },
        strong: {
            label: 'Strong',
            description: 'A heavier rule in the text colour.',
            style: { base: { borderTop: '2px solid token:color.text' } },
        },
        accent: {
            label: 'Accent',
            description: 'A short rule in the primary colour, to mark the start of a section.',
            style: { base: { width: '4rem', marginInline: '0', borderTop: '3px solid token:color.primary' } },
        },
        dashed: {
            label: 'Dashed',
            description: 'A dashed hairline, for a lighter separation.',
            style: { base: { borderTop: '1px dashed token:color.border' } },
        },
    },
    style: () => ({
        base: {
            width: '100%',
            border: '0',
            borderTop: '1px solid token:color.border',
            marginBlock: 'token:spacing.md',
        },
    }),
});
