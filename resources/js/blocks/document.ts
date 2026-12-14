import type { BlockDefinition, StyleObject } from './define.ts';
import { findBlock } from './registry.ts';
import { type Breakpoints, compileStyle, defaultBreakpoints, mergeStyles } from './style.ts';

export type BlockNode = {
    id: string;
    type: string;
    props?: unknown;
    variant?: string;
    /** Rendered as the block's HTML `id`, so links can jump to it. */
    anchor?: string;
    style?: StyleObject;
    children?: BlockNode[];
    effects?: string[];
};

export type PreparedBlock = {
    id: string;
    type: string;
    anchor?: string;
    definition: BlockDefinition | null;
    props: unknown;
    /** Why the block can't be rendered, for blocks that fail their schema or have an unknown type. */
    problem: string | null;
    children: PreparedBlock[];
};

const safeId = /^[A-Za-z0-9_-]{1,64}$/;

export function blockSelector(id: string) {
    return `[data-block="${id}"]`;
}

function isNode(value: unknown): value is BlockNode {
    return (
        typeof value === 'object' &&
        value !== null &&
        typeof (value as BlockNode).id === 'string' &&
        safeId.test((value as BlockNode).id) &&
        typeof (value as BlockNode).type === 'string'
    );
}

/**
 * Parses a block tree for rendering and compiles its CSS. Blocks that fail validation are kept as
 * placeholders rather than thrown away, because previews also show unsaved, possibly invalid, content.
 */
export function prepareBlocks(blocks: unknown, sizes: Breakpoints = defaultBreakpoints) {
    const css: string[] = [];

    const prepare = (nodes: unknown): PreparedBlock[] =>
        (Array.isArray(nodes) ? nodes : []).filter(isNode).map((node) => {
            const definition = findBlock(node.type) ?? null;
            const children = prepare(node.children);

            if (!definition) {
                const problem = `Unknown block type “${node.type}”`;
                return {
                    id: node.id,
                    type: node.type,
                    anchor: node.anchor,
                    definition,
                    props: null,
                    problem,
                    children,
                };
            }

            const parsed = definition.props.safeParse(node.props ?? {});

            if (!parsed.success) {
                const issue = parsed.error.issues[0];
                const problem = `${definition.name}: ${issue.path.join('.') || 'props'} ${issue.message.toLowerCase()}`;
                return {
                    id: node.id,
                    type: node.type,
                    anchor: node.anchor,
                    definition,
                    props: null,
                    problem,
                    children,
                };
            }

            const variants = Object.entries(definition.variants ?? {});
            const variant = (node.variant && definition.variants?.[node.variant]) || variants[0]?.[1];
            const style = mergeStyles(definition.style?.(parsed.data), variant?.style, node.style);
            css.push(compileStyle(blockSelector(node.id), style, sizes));

            return {
                id: node.id,
                type: node.type,
                anchor: node.anchor,
                definition,
                props: parsed.data,
                problem: null,
                children,
            };
        });

    const prepared = prepare(blocks);

    return { blocks: prepared, css: css.join('') };
}
