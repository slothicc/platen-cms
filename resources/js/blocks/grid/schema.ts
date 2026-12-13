import { z } from 'zod';

import { defineBlock, spacing, spacingValue } from '../define.ts';

export const props = z.strictObject({
    columns: z.int().min(1).max(12).default(12).describe('Column tracks from the md breakpoint up.'),
    gap: spacing.default('md'),
});

export type GridProps = z.output<typeof props>;

export default defineBlock({
    type: 'grid',
    name: 'Grid',
    category: 'layout',
    version: 1,
    description:
        'A grid of equal column tracks. Below the md breakpoint children stack in one column; from md up, place each ' +
        'child with gridColumn and gridRow in its own style (for example "md": { "gridColumn": "1 / span 7" }). ' +
        'Children may overlap when their placements cross, which suits editorial layouts.',
    props,
    accepts: { children: true, effects: true },
    style: ({ columns, gap }) => ({
        base: { display: 'grid', gap: spacingValue(gap), gridTemplateColumns: 'minmax(0, 1fr)' },
        md: { gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` },
    }),
});
