import { z } from 'zod';

import { defineBlock } from '../define.ts';

export const props = z.strictObject({
    width: z
        .enum(['narrow', 'default', 'wide', 'full'])
        .default('default')
        .describe('narrow suits long-form text, wide suits galleries, full spans the whole width.'),
});

export type ContainerProps = z.output<typeof props>;

export default defineBlock({
    type: 'container',
    name: 'Container',
    category: 'layout',
    version: 1,
    description: 'Centres its children and limits them to a readable width, with side padding on small screens.',
    props,
    accepts: { children: true, effects: true },
    style: ({ width }) => ({
        base: {
            width: '100%',
            marginInline: 'auto',
            paddingInline: 'token:spacing.md',
            ...(width !== 'full' && { maxWidth: `token:container.${width}` }),
        },
    }),
});
