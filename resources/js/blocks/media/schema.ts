import { z } from 'zod';

import { defineBlock } from '../define.ts';

export const props = z.strictObject({
    media_id: z
        .int()
        .positive()
        .nullable()
        .default(null)
        .describe('An image or video from the media library.')
        .meta({ title: 'Image', widget: 'media' }),
    alt: z
        .string()
        .max(300)
        .default('')
        .describe('Describes the image for people who cannot see it. Leave empty only for decoration.')
        .meta({ title: 'Alt text', widget: 'textarea' }),
    caption: z.string().max(500).optional().meta({ widget: 'textarea' }),
    fit: z.enum(['cover', 'contain']).default('cover'),
    focal: z
        .strictObject({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) })
        .optional()
        .describe('The point to keep in view when the image is cropped, from 0 to 1 on each axis.'),
});

export type MediaProps = z.output<typeof props>;

export default defineBlock({
    type: 'media',
    name: 'Media',
    category: 'element',
    version: 1,
    description:
        'An image or video from the media library. Set aspectRatio in its style to crop it to a shape; the focal ' +
        'point keeps the important part in view.',
    props,
    styles: ['typography', 'spacing', 'size', 'border', 'effects'],
    accepts: { effects: true },
    variants: {
        default: { label: 'Default', description: 'Softly rounded corners.', style: {} },
        rounded: {
            label: 'Rounded',
            description: 'Large rounded corners, for a friendlier feel.',
            style: { base: { borderRadius: 'token:radius.lg' } },
        },
        circle: {
            label: 'Circle',
            description: 'A round crop, for a portrait or an avatar.',
            style: { base: { aspectRatio: '1 / 1', borderRadius: 'token:radius.pill' } },
        },
        framed: {
            label: 'Framed',
            description: 'A border and shadow, so the image lifts off the page.',
            style: {
                base: {
                    border: '1px solid token:color.border',
                    borderRadius: 'token:radius.lg',
                    boxShadow: 'token:shadow.card',
                },
            },
        },
    },
    style: () => ({ base: { margin: '0', overflow: 'hidden', borderRadius: 'token:radius.md' } }),
});
