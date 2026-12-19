import { z } from 'zod';

import { defineBlock } from '../define.ts';

export const props = z.strictObject({
    pattern: z
        .uuid()
        .describe('The id of a pattern from the pattern library. Use list_patterns to find one.')
        .meta({ title: 'Pattern' }),
    values: z
        .record(z.string(), z.unknown())
        .default({})
        .describe(
            'A value for each of the pattern\'s parameters, by handle, such as { "heading": "Our work" }. ' +
                "Parameters left out use the pattern's defaults.",
        ),
});

export type PatternProps = z.output<typeof props>;

export default defineBlock({
    type: 'pattern',
    name: 'Pattern',
    category: 'layout',
    version: 1,
    description:
        'A saved arrangement of blocks from the pattern library, such as a hero or a pricing table, filled in ' +
        "through the pattern's parameters. Editing the pattern changes every page that uses it. To reshape one " +
        'copy freely, use the pattern as plain blocks instead (detach it).',
    props,
    styles: [],
});
