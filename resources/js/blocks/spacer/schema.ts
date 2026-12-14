import { z } from 'zod';

import { defineBlock, spacing, spacingValue } from '../define.ts';

export const props = z.strictObject({
    size: spacing.default('lg'),
});

export type SpacerProps = z.output<typeof props>;

export default defineBlock({
    type: 'spacer',
    name: 'Spacer',
    category: 'layout',
    version: 1,
    description: 'Empty vertical space from the spacing scale. Prefer a stack gap when spacing items evenly.',
    props,
    styles: ['size'],
    style: ({ size }) => ({ base: { height: spacingValue(size) } }),
});
