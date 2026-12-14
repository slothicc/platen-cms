import { z } from 'zod';

import { defineBlock } from '../define.ts';

export const shapes = ['circle', 'square', 'pill', 'blob', 'wave', 'arch'] as const;

export const props = z.strictObject({
    shape: z.enum(shapes).default('blob').meta({ widget: 'shape' }),
});

export type ShapeProps = z.output<typeof props>;

export default defineBlock({
    type: 'shape',
    name: 'Shape',
    category: 'element',
    version: 1,
    description:
        'A decorative vector shape filled with the text colour (set color, often a colour token). Combine with a ' +
        'layer to sit shapes behind or around content; a wave makes a soft edge between sections.',
    props,
    styles: ['colour', 'spacing', 'size', 'effects'],
    accepts: { effects: true },
    style: ({ shape }) => ({
        base: {
            color: 'token:color.primary',
            width: '100%',
            aspectRatio: shape === 'wave' ? '8 / 1' : shape === 'pill' ? '2 / 1' : '1 / 1',
        },
    }),
});
