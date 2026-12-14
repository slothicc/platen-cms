import { z } from 'zod';

import { defineBlock } from '../define.ts';

export const props = z.strictObject({
    url: z
        .string()
        .max(2000)
        .regex(/^https:\/\//, 'Embeds must use an https:// address.')
        .describe('A YouTube or Vimeo video address. Anything else is shown as a link.')
        .meta({ title: 'Video address' }),
    title: z.string().max(200).default('Embedded video').describe('Describes the embed for screen readers.'),
});

export type EmbedProps = z.output<typeof props>;

export default defineBlock({
    type: 'embed',
    name: 'Embed',
    category: 'element',
    version: 1,
    description: 'A video from YouTube or Vimeo, in a 16:9 frame by default (change aspectRatio in its style).',
    props,
    styles: ['spacing', 'size', 'border', 'effects'],
    starter: { props: { url: 'https://www.youtube.com/watch?v=' } },
    style: () => ({
        base: { width: '100%', aspectRatio: '16 / 9', overflow: 'hidden', borderRadius: 'token:radius.md' },
    }),
});
