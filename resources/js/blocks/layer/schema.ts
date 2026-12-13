import { z } from 'zod';

import { defineBlock } from '../define.ts';

export const props = z.strictObject({});

export type LayerProps = z.output<typeof props>;

export default defineBlock({
    type: 'layer',
    name: 'Layer',
    category: 'layout',
    version: 1,
    description:
        'Stacks its children on top of each other in the same space, like layers in a design tool. Later children ' +
        'sit above earlier ones; position each with alignSelf, justifySelf, margins and zIndex in its style. ' +
        'Use it for text over an image or decorative shapes behind content.',
    props,
    accepts: { children: true, effects: true },
    style: () => ({
        base: { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gridTemplateRows: 'minmax(0, 1fr)' },
    }),
});
