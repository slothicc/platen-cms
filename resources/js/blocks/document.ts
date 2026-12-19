import { type DataField, type DataRecord, fieldLabel, isBound, lookup } from './binding.ts';
import { isParam } from './patterns.ts';
import type { BlockDefinition, StyleObject } from './define.ts';
import { findBlock } from './registry.ts';
import { compileStyle, mergeStyles } from './style.ts';
import { defaultTokens, overrideCss, type ThemeOverrides, type Tokens } from './tokens.ts';

export type BlockNode = {
    id: string;
    type: string;
    props?: unknown;
    variant?: string;
    /** Rendered as the block's HTML `id`, so links can jump to it. */
    anchor?: string;
    style?: StyleObject;
    /** Token overrides for everything inside the block. */
    theme?: ThemeOverrides;
    children?: BlockNode[];
    effects?: string[];
};

export type PreparedBlock = {
    id: string;
    type: string;
    anchor?: string;
    /** The theme's effect presets this block uses. */
    effects?: string[];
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

/** The effects a block names, without anything that isn't a plain preset name. */
function effectNames(node: BlockNode) {
    const names = Array.isArray(node.effects)
        ? node.effects.filter((name) => typeof name === 'string' && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(name))
        : [];

    return names.length > 0 ? names : undefined;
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
 * The record bound props read from, such as the page being previewed. With `fields`, a prop bound to an
 * empty field shows the field's name, so the editor shows where the value will go.
 */
export type BindingScope = {
    record: DataRecord;
    fields?: DataField[];
    /** Where a pattern is edited: the values its `$param` props show, which are its parameters' defaults. */
    params?: Record<string, unknown>;
};

/** Gives bound props their record's values. Values a prop can't take are dropped by `parseProps`. */
function resolveProps(props: unknown, scope: BindingScope | undefined) {
    if (typeof props !== 'object' || props === null) {
        return { props, bound: [] as string[] };
    }

    const resolved: Record<string, unknown> = { ...(props as Record<string, unknown>) };
    const bound: string[] = [];
    for (const [key, value] of Object.entries(resolved)) {
        if (isParam(value)) {
            bound.push(key);
            const next = scope?.params?.[value.$param];
            if (next === undefined || next === null) {
                delete resolved[key];
            } else {
                resolved[key] = next;
            }
            continue;
        }
        if (!isBound(value)) {
            continue;
        }
        bound.push(key);
        const next =
            (scope && lookup(scope.record, value.$bind)) ??
            (scope?.fields ? fieldLabel(scope.fields, value.$bind) : undefined);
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
 */
export function prepareBlocks(blocks: unknown, tokens: Tokens = defaultTokens, scope?: BindingScope) {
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
                    effects: effectNames(node),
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
                    effects: effectNames(node),
                    definition,
                    props: null,
                    problem,
                    children,
                };
            }

            const variants = Object.entries(definition.variants ?? {});
            const variant = (node.variant && definition.variants?.[node.variant]) || variants[0]?.[1];
            const style = mergeStyles(definition.style?.(parsed.data), variant?.style, node.style);
            css.push(compileStyle(blockSelector(node.id), style, tokens.breakpoints));
            css.push(overrideCss(blockSelector(node.id), node.theme, tokens));

            return {
                id: node.id,
                type: node.type,
                anchor: node.anchor,
                effects: effectNames(node),
                definition,
                props: parsed.data,
                problem: null,
                children,
            };
        });

    const prepared = prepare(blocks);

    return { blocks: prepared, css: css.join('') };
}
