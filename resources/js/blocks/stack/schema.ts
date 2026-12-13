import { z } from 'zod';

import { defineBlock, spacing, spacingValue } from '../define.ts';

export const props = z.strictObject({
    direction: z.enum(['vertical', 'horizontal']).default('vertical'),
    gap: spacing.default('md'),
    align: z
        .enum(['start', 'center', 'end', 'stretch', 'baseline'])
        .default('stretch')
        .describe('How children line up across the stack.'),
    justify: z
        .enum(['start', 'center', 'end', 'between'])
        .default('start')
        .describe('How children are spread along the stack.'),
    wrap: z.boolean().default(false).describe('Let a horizontal stack flow onto more lines.'),
});

export type StackProps = z.output<typeof props>;

const alignments = { start: 'flex-start', center: 'center', end: 'flex-end', stretch: 'stretch', baseline: 'baseline' };
const justifications = { start: 'flex-start', center: 'center', end: 'flex-end', between: 'space-between' };

export default defineBlock({
    type: 'stack',
    name: 'Stack',
    category: 'layout',
    version: 1,
    description:
        'Lays children out in a single row or column with even spacing. The everyday tool for grouping a heading, ' +
        'text and buttons. For two-dimensional layouts use a grid.',
    props,
    accepts: { children: true, effects: true },
    style: ({ direction, gap, align, justify, wrap }) => ({
        base: {
            display: 'flex',
            flexDirection: direction === 'vertical' ? 'column' : 'row',
            flexWrap: wrap ? 'wrap' : 'nowrap',
            gap: spacingValue(gap),
            alignItems: alignments[align],
            justifyContent: justifications[justify],
        },
    }),
});
