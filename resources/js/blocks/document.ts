import {
    type Binding,
    type BindingData,
    type DataField,
    type DataRecord,
    fieldLabel,
    isBound,
    lookup,
    selectRecords,
    sourceHandle,
} from './binding.ts';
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
    /** For blocks that repeat per record, such as `repeat`: where the records come from. */
    binding?: Binding;
};

export type PreparedBlock = {
    id: string;
    /** Tells apart the copies of a block inside a `repeat`, one per record. */
    key?: string;
    /** Inside a repeat, every copy after the first record's: the editor only edits the first. */
    copy?: boolean;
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

/** The record bound props read from: one of a repeat's records, or none to show the repeat's template. */
type Scope = { record: DataRecord | null; fields?: DataField[]; copy?: boolean } | null;

/**
 * Gives bound props their record's values. Without a record they show the field's name, so a repeat with
 * nothing to show still previews its layout. Values a prop can't take are dropped by `parseProps`.
 */
function resolveProps(props: unknown, scope: Scope) {
    if (typeof props !== 'object' || props === null) {
        return { props, bound: [] as string[] };
    }

    const resolved: Record<string, unknown> = { ...(props as Record<string, unknown>) };
    const bound: string[] = [];
    for (const [key, value] of Object.entries(resolved)) {
        if (!isBound(value) || !scope) {
            continue;
        }
        bound.push(key);
        const next = scope.record ? lookup(scope.record, value.$bind) : fieldLabel(scope.fields, value.$bind);
        if (next === undefined) {
            delete resolved[key];
        } else {
            resolved[key] = next;
        }
    }

    return { props: resolved, bound };
}

function parseProps(definition: BlockDefinition, props: unknown, bound: string[]) {
    const parsed = definition.props.safeParse(props ?? {});
    if (parsed.success || bound.length === 0) {
        return parsed;
    }

    const unbound = { ...(props as Record<string, unknown>) };
    for (const key of bound) {
        delete unbound[key];
    }
    const fallback = definition.props.safeParse(unbound);

    return fallback.success ? fallback : parsed;
}

/**
 * Parses a block tree for rendering and compiles its CSS. Blocks that fail validation are kept as
 * placeholders rather than thrown away, because previews also show unsaved, possibly invalid, content.
 * `data` holds the collections `repeat` blocks bind to, as far as they have loaded.
 */
export function prepareBlocks(blocks: unknown, sizes: Breakpoints = defaultBreakpoints, data: BindingData = {}) {
    const css: string[] = [];
    const compiled = new Set<string>();

    const repeat = (node: BlockNode, outer: Scope): PreparedBlock[] => {
        const collection = data[sourceHandle(node.binding?.source) ?? ''];
        const records = collection && node.binding ? selectRecords(collection.records, node.binding) : [];

        if (records.length === 0) {
            return prepare(node.children, { record: null, fields: collection?.collection.fields, copy: outer?.copy });
        }

        return records.flatMap((record, index) =>
            prepare(node.children, { record, copy: outer?.copy || index > 0 }).map((child) => ({
                ...child,
                key: `${record.id}:${child.id}`,
            })),
        );
    };

    const prepare = (nodes: unknown, scope: Scope): PreparedBlock[] =>
        (Array.isArray(nodes) ? nodes : []).filter(isNode).map((node) => {
            const definition = findBlock(node.type) ?? null;
            const children = definition?.accepts?.bindings ? repeat(node, scope) : prepare(node.children, scope);

            if (!definition) {
                const problem = `Unknown block type “${node.type}”`;
                return {
                    id: node.id,
                    type: node.type,
                    anchor: node.anchor,
                    copy: scope?.copy,
                    definition,
                    props: null,
                    problem,
                    children,
                };
            }

            const { props, bound } = resolveProps(node.props, scope);
            const parsed = parseProps(definition, props, bound);

            if (!parsed.success) {
                const issue = parsed.error.issues[0];
                const problem = `${definition.name}: ${issue.path.join('.') || 'props'} ${issue.message.toLowerCase()}`;
                return {
                    id: node.id,
                    type: node.type,
                    anchor: node.anchor,
                    copy: scope?.copy,
                    definition,
                    props: null,
                    problem,
                    children,
                };
            }

            const variants = Object.entries(definition.variants ?? {});
            const variant = (node.variant && definition.variants?.[node.variant]) || variants[0]?.[1];
            const style = mergeStyles(definition.style?.(parsed.data), variant?.style, node.style);
            // Repeated blocks share one id, and so one set of rules...
            if (!compiled.has(node.id)) {
                compiled.add(node.id);
                css.push(compileStyle(blockSelector(node.id), style, sizes));
            }

            return {
                id: node.id,
                type: node.type,
                anchor: node.anchor,
                copy: scope?.copy,
                definition,
                props: parsed.data,
                problem: null,
                children,
            };
        });

    const prepared = prepare(blocks, null);

    return { blocks: prepared, css: css.join('') };
}
