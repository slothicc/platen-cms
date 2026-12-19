/**
 * Writes `resources/blocks.manifest.json`: every block's props as JSON Schema, plus the style rules. The Rust
 * validator embeds it, and the MCP block catalogue will serve it. Run with `npm run blocks:manifest`.
 */
import { writeFileSync } from 'node:fs';

import { z } from 'zod';

import { pageMeta, templates } from './page.ts';
import {
    breakpoints,
    linkHref,
    states,
    styleKeys,
    styleProperties,
    tokenGroups,
    unitlessProperties,
} from './define.ts';
import { blockDefinitions } from './registry.ts';
import { richText } from './text/schema.ts';

const manifest = {
    schemaVersion: 1,
    style: { keys: styleKeys, breakpoints, states, properties: styleProperties, unitlessProperties, tokenGroups },
    /** Value formats shared with collection fields. */
    fields: {
        richText: z.toJSONSchema(richText, { io: 'input', target: 'draft-2020-12' }),
        link: z.toJSONSchema(linkHref, { io: 'input', target: 'draft-2020-12' }),
    },
    page: {
        templates: Object.entries(templates).map(([name, template]) => ({ name, ...template })),
        meta: z.toJSONSchema(pageMeta, { io: 'input', target: 'draft-2020-12' }),
    },
    blocks: blockDefinitions.map((block) => ({
        type: block.type,
        name: block.name,
        description: block.description,
        category: block.category,
        version: block.version,
        interactive: block.interactive ?? false,
        accepts: {
            children: block.accepts?.children ?? false,
            bindings: block.accepts?.bindings ?? false,
            effects: block.accepts?.effects ?? false,
            theme: block.accepts?.theme ?? false,
        },
        variants: Object.entries(block.variants ?? {}).map(([name, variant]) => ({
            name,
            label: variant.label,
            description: variant.description ?? null,
        })),
        props: z.toJSONSchema(block.props, { io: 'input', target: 'draft-2020-12' }),
    })),
};

const path = new URL('../../blocks.manifest.json', import.meta.url);
writeFileSync(path, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`Wrote ${manifest.blocks.length} blocks to ${path.pathname}`);
