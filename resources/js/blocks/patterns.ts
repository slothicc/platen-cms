import type { SchemaField } from '../collections/schema.ts';
import type { BlockNode } from './document.ts';

/**
 * Patterns: saved block trees with parameters. A pattern holds one root block whose props may be
 * `{ "$param": "handle" }`. A `pattern` block names a pattern and gives each parameter a value; the pattern's
 * tree is expanded with them wherever it is shown. Mirrors `src/blocks/pattern.rs`.
 */

export type PatternContent = {
    schema_version: number;
    description?: string;
    category?: string;
    /** Collection fields: a pattern's parameters are filled in the way a record's fields are. */
    parameters: SchemaField[];
    defaults: Record<string, unknown>;
    blocks: BlockNode[];
};

/** A pattern as the library lists it: its latest saved version. */
export type Pattern = { id: string; title: string; slug: string | null; content: PatternContent };

export type ParamValue = { $param: string };

/** An expanded block's id is its instance's id, then `__`, then the pattern block's own id. */
export const idSeparator = '__';

export function isParam(value: unknown): value is ParamValue {
    return typeof value === 'object' && value !== null && typeof (value as ParamValue).$param === 'string';
}

/** What a pattern shows for each parameter: the instance's value, else the pattern's default. */
export function withDefaults(pattern: Pattern, values: unknown): Record<string, unknown> {
    const given = typeof values === 'object' && values !== null ? (values as Record<string, unknown>) : {};

    return { ...pattern.content.defaults, ...given };
}

/** The block with each `$param` prop replaced by its value, or removed when it has none. */
function fill(block: BlockNode, values: Record<string, unknown>, id: (block: BlockNode) => string): BlockNode {
    const props =
        typeof block.props === 'object' && block.props !== null
            ? Object.fromEntries(
                  Object.entries(block.props as Record<string, unknown>).flatMap(([key, value]) => {
                      if (!isParam(value)) {
                          return [[key, value]];
                      }
                      const filled = values[value.$param];

                      return filled === undefined || filled === null ? [] : [[key, filled]];
                  }),
              )
            : block.props;

    return {
        ...block,
        id: id(block),
        ...(block.props !== undefined && { props }),
        ...(block.children && { children: block.children.map((child) => fill(child, values, id)) }),
    };
}

/**
 * The pattern's root block for one instance. Its id is the instance's, and its descendants' ids start with
 * it, so the same pattern can appear on a page more than once.
 */
export function expandPattern(pattern: Pattern, instanceId: string, values: unknown): BlockNode | null {
    const [root] = pattern.content.blocks;
    if (!root) {
        return null;
    }

    return fill(root, withDefaults(pattern, values), (block) =>
        block === root ? instanceId : `${instanceId}${idSeparator}${block.id}`.slice(0, 64),
    );
}

/**
 * Replaces every `pattern` block with the blocks it stands for. `owners` says which instance each expanded
 * descendant belongs to, so the editor can select the instance when one is clicked. A pattern that can't be
 * found stays as it is, and renders as a placeholder.
 */
export function expandPatterns(blocks: BlockNode[], patterns: Pattern[]) {
    const owners: Record<string, string> = {};
    const library = new Map(patterns.map((pattern) => [pattern.id, pattern]));

    const expand = (nodes: BlockNode[]): BlockNode[] =>
        nodes.map((node) => {
            if (node.type === 'pattern') {
                const props = (node.props ?? {}) as { pattern?: string; values?: unknown };
                const pattern = props.pattern ? library.get(props.pattern) : undefined;
                const expanded = pattern && expandPattern(pattern, node.id, props.values);

                if (expanded) {
                    const own = (child: BlockNode) => {
                        owners[child.id] = node.id;
                        child.children?.forEach(own);
                    };
                    expanded.children?.forEach(own);

                    return expanded;
                }

                return node;
            }

            return node.children ? { ...node, children: expand(node.children) } : node;
        });

    return { blocks: expand(blocks), owners };
}

/**
 * The pattern as plain blocks the page can reshape freely: parameters filled in, and every block given a
 * fresh id from `newId`.
 */
export function detachPattern(pattern: Pattern, values: unknown, newId: (type: string) => string): BlockNode | null {
    const [root] = pattern.content.blocks;
    if (!root) {
        return null;
    }

    const ids = new Map<BlockNode, string>();
    const fresh = (block: BlockNode) => ids.get(block) ?? ids.set(block, newId(block.type)).get(block)!;

    return fill(root, withDefaults(pattern, values), fresh);
}
