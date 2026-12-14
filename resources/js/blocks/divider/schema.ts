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
    style: () => ({
        base: {
            width: '100%',
            border: '0',
            borderTop: '1px solid token:color.border',
            marginBlock: 'token:spacing.md',
        },
    }),
});
