import { z } from 'zod';

import { defineBlock, spacing, spacingValue } from '../define.ts';

export const props = z.strictObject({
    columns: z.int().min(1).max(6).default(3).describe('Records side by side from the md breakpoint up.'),
    gap: spacing.default('md'),
    empty: z
        .string()
        .trim()
        .max(300)
        .optional()
        .meta({ title: 'When nothing matches' })
        .describe('Shown on the site when no records match.'),
});

export type RepeatProps = z.output<typeof props>;

export default defineBlock({
    type: 'repeat',
    name: 'Repeat',
    category: 'layout',
    version: 1,
    description:
        'Renders its children once per record of a collection, laid out in a grid. Set the block\'s "binding" to ' +
        '{ "source": "collection:{handle}", "filter": { "field": value }, "sort": "field" or "-field", "limit": n }. ' +
        'Any prop of a block inside can take its value from the record with { "$bind": "record.field" }; ' +
        'record.title, record.slug and record.url work for every collection, and a group field is reached as ' +
        'record.group.field.',
    props,
    accepts: { children: true, bindings: true },
    starter: {
        children: [
            {
                type: 'stack',
                children: [{ type: 'heading', props: { level: 3, text: { $bind: 'record.title' } } }],
            },
        ],
    },
    style: ({ columns, gap }) => ({
        base: { display: 'grid', gap: spacingValue(gap), gridTemplateColumns: 'minmax(0, 1fr)' },
        md: { gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` },
    }),
});
