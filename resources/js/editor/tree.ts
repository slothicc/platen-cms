import type { SchemaField } from '../collections/schema.ts';
import type { Starter } from '../blocks/define.ts';
import type { BlockNode } from '../blocks/document.ts';
import type { ThemeOverrides } from '../blocks/tokens.ts';
import { findBlock as findDefinition } from '../blocks/registry.ts';

export type PageContent = {
    schema_version: number;
    template: string;
    meta: Record<string, unknown>;
    /** Values for the fields the Pages collection gives every page. */
    fields?: Record<string, unknown>;
    /** Token overrides for the whole page. */
    theme?: ThemeOverrides;
    blocks: BlockNode[];
    /** A pattern is edited as a page whose settings are these, with no template or meta of its own. */
    description?: string;
    category?: string;
    parameters?: SchemaField[];
    defaults?: Record<string, unknown>;
};

export function newBlockId(type: string) {
    const random = Array.from(crypto.getRandomValues(new Uint8Array(4)), (byte) => byte.toString(36).padStart(2, '0'))
        .join('')
        .slice(0, 6);

    return `${type}-${random}`;
}

/** Builds a new block from its definition's starter, with fresh ids all the way down. */
export function createBlock(type: string, starter: Starter | undefined = findDefinition(type)?.starter): BlockNode {
    const children = starter?.children?.map((child) => createBlock(child.type, child));

    return {
        id: newBlockId(type),
        type,
        props: structuredClone(starter?.props ?? {}),
        ...(children?.length ? { children } : {}),
    };
}

export function findBlock(blocks: BlockNode[], id: string): BlockNode | null {
    for (const block of blocks) {
        if (block.id === id) {
            return block;
        }
        const found = findBlock(block.children ?? [], id);
        if (found) {
            return found;
        }
    }

    return null;
}

/** The block's parent (`null` at the top level) and its position among its siblings. */
export function findPosition(
    blocks: BlockNode[],
    id: string,
    parent: BlockNode | null = null,
): { parent: BlockNode | null; index: number } | null {
    for (const [index, block] of blocks.entries()) {
        if (block.id === id) {
            return { parent, index };
        }
        const found = findPosition(block.children ?? [], id, block);
        if (found) {
            return found;
        }
    }

    return null;
}

export function contains(block: BlockNode, id: string): boolean {
    return (block.children ?? []).some((child) => child.id === id || contains(child, id));
}

/** Whether a block of `childType` may be placed inside `parentType` (`null` is the top of the page). */
export function canContain(parentType: string | null, childType: string) {
    if (parentType === null) {
        return true;
    }

    const allowed = findDefinition(parentType)?.accepts?.children ?? false;

    return Array.isArray(allowed) ? allowed.includes(childType) : allowed;
}

export function updateBlock(blocks: BlockNode[], id: string, change: (block: BlockNode) => BlockNode): BlockNode[] {
    return blocks.map((block) => {
        if (block.id === id) {
            return change(block);
        }

        return block.children ? { ...block, children: updateBlock(block.children, id, change) } : block;
    });
}

export function removeBlock(blocks: BlockNode[], id: string): BlockNode[] {
    return blocks
        .filter((block) => block.id !== id)
        .map((block) => (block.children ? { ...block, children: removeBlock(block.children, id) } : block));
}

export function insertBlock(
    blocks: BlockNode[],
    parentId: string | null,
    index: number,
    block: BlockNode,
): BlockNode[] {
    if (parentId === null) {
        return [...blocks.slice(0, index), block, ...blocks.slice(index)];
    }

    return updateBlock(blocks, parentId, (parent) => ({
        ...parent,
        children: insertBlock(parent.children ?? [], null, index, block),
    }));
}

/**
 * Moves a block to `index` among `parentId`'s children, where `index` counts the children as they are
 * before the move. Moves into the block itself, or anywhere it can't go, leave the tree unchanged.
 */
export function moveBlock(blocks: BlockNode[], id: string, parentId: string | null, index: number): BlockNode[] {
    const block = findBlock(blocks, id);
    const from = findPosition(blocks, id);
    const parent = parentId === null ? null : findBlock(blocks, parentId);

    if (!block || !from || (parentId !== null && (!parent || parent.id === id || contains(block, parentId)))) {
        return blocks;
    }

    if (!canContain(parent?.type ?? null, block.type)) {
        return blocks;
    }

    const sameParent = (from.parent?.id ?? null) === parentId;
    const target = sameParent && from.index < index ? index - 1 : index;

    return insertBlock(removeBlock(blocks, id), parentId, target, block);
}

/** A copy of a block with new IDs throughout. Anchors stay with the original, as they must be unique. */
function withFreshIds(block: BlockNode): BlockNode {
    const copy: BlockNode = {
        ...structuredClone(block),
        id: newBlockId(block.type),
        ...(block.children ? { children: block.children.map(withFreshIds) } : {}),
    };
    delete copy.anchor;

    return copy;
}

export function duplicateBlock(blocks: BlockNode[], id: string): { blocks: BlockNode[]; id: string | null } {
    const block = findBlock(blocks, id);
    const position = findPosition(blocks, id);

    if (!block || !position) {
        return { blocks, id: null };
    }

    const copy = withFreshIds(block);

    return { blocks: insertBlock(blocks, position.parent?.id ?? null, position.index + 1, copy), id: copy.id };
}

/**
 * Groups validation errors from the server, keyed like `content.blocks.0.children.1.props.level`, by the
 * block they belong to. Errors outside any block are listed under `page`.
 */
export function errorsByBlock(blocks: BlockNode[], errors: Record<string, string>) {
    const byBlock: Record<string, { field: string; message: string }[]> = {};
    const page: { field: string; message: string }[] = [];

    for (const [key, message] of Object.entries(errors)) {
        if (!key.startsWith('content')) {
            continue;
        }

        const segments = key.split('.').slice(1);
        let siblings: BlockNode[] | undefined = segments[0] === 'blocks' ? blocks : undefined;
        let block: BlockNode | null = null;
        let rest = segments.slice(1);

        while (siblings && /^\d+$/.test(rest[0] ?? '')) {
            block = siblings[Number(rest[0])] ?? null;
            rest = rest.slice(1);
            siblings = rest[0] === 'children' ? block?.children : undefined;
            if (siblings) {
                rest = rest.slice(1);
            }
        }

        const entry = { field: (block ? rest : segments).join('.'), message };
        if (block) {
            (byBlock[block.id] ??= []).push(entry);
        } else {
            page.push(entry);
        }
    }

    return { byBlock, page };
}

/** Whether a block takes any children at all. */
export function acceptsChildren(type: string) {
    const allowed = findDefinition(type)?.accepts?.children ?? false;

    return Array.isArray(allowed) ? allowed.length > 0 : allowed;
}

/** Drops style rules left empty in the style panel, which the server would reject. */
export function withoutEmptyStyles(blocks: BlockNode[]): BlockNode[] {
    return blocks.map((block) => {
        const { style, children, ...rest } = block;
        const cleaned = Object.fromEntries(
            Object.entries(style ?? {})
                .map(([key, rules]) => [
                    key,
                    Object.fromEntries(Object.entries(rules ?? {}).filter(([, value]) => value !== '')),
                ])
                .filter(([, rules]) => Object.keys(rules as object).length > 0),
        );

        return {
            ...rest,
            ...(Object.keys(cleaned).length > 0 && { style: cleaned }),
            ...(children && { children: withoutEmptyStyles(children) }),
        };
    });
}

/** Sets an optional field on a block, or removes it when `value` is `undefined`. */
export function withField<Key extends 'variant' | 'anchor' | 'style' | 'theme' | 'effects'>(
    block: BlockNode,
    key: Key,
    value: BlockNode[Key],
): BlockNode {
    const next = { ...block };
    if (value === undefined) {
        delete next[key];
    } else {
        next[key] = value;
    }

    return next;
}
