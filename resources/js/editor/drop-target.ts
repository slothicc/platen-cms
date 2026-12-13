import type { BlockNode } from '@/blocks/document';

import type { DragPayload } from './drag';
import { canContain, contains, findBlock } from './tree';

export type Box = { left: number; top: number; width: number; height: number };
export type DropTarget = { parentId: string | null; index: number; indicator: Box & { kind: 'line' | 'box' } };

type Axis = 'y' | 'x' | 'grid';

const EDGE = 10;

const blockId = (element: Element | null) => element?.getAttribute('data-block') ?? null;
const parentBlock = (element: Element) => element.parentElement?.closest('[data-block]') ?? null;

/** The blocks directly inside a container element, or at the top of the page for `null`. */
function childBlocks(doc: Document, container: Element | null) {
    return [...(container ?? doc.body).querySelectorAll('[data-block]')].filter(
        (element) => parentBlock(element) === container,
    );
}

function axisOf(element: Element) {
    const style = element.ownerDocument.defaultView?.getComputedStyle(element);
    if (!style) return 'y';
    if (style.display.includes('flex') && style.flexDirection.startsWith('row')) return 'x';
    if (style.display.includes('grid') && style.gridTemplateColumns.trim().split(/\s+/).length > 1) return 'grid';
    return 'y';
}

/**
 * Where a dragged block would land at a point in the frame: inside the innermost block under the pointer
 * that accepts it, placed among that block's children by the pointer's position. Near a container's own
 * edge the drop goes beside the container instead, so blocks can be placed between sections.
 */
export function findDropTarget(
    doc: Document,
    blocks: BlockNode[],
    payload: DragPayload,
    x: number,
    y: number,
): DropTarget | null {
    const moving = payload.kind === 'move' ? findBlock(blocks, payload.id) : null;
    const type = payload.kind === 'new' ? payload.type : moving?.type;
    if (!type) return null;

    const accepts = (element: Element | null) => {
        if (element === null) return canContain(null, type);
        const id = blockId(element);
        const node = id ? findBlock(blocks, id) : null;
        if (!node || (moving && (node.id === moving.id || contains(moving, node.id)))) return false;
        return canContain(node.type, type);
    };

    let container: Element | null = doc.elementFromPoint(x, y)?.closest('[data-block]') ?? null;
    while (container && !accepts(container)) {
        container = parentBlock(container);
    }

    while (container) {
        const parent = parentBlock(container);
        if (!accepts(parent)) break;

        const rect = container.getBoundingClientRect();
        const axis = parent ? axisOf(parent) : 'y';
        const vertical = axis === 'y';
        const nearStart = vertical ? y - rect.top < EDGE : x - rect.left < EDGE;
        const nearEnd = vertical ? rect.bottom - y < EDGE : rect.right - x < EDGE;
        if (!nearStart && !nearEnd) break;

        const siblings = childBlocks(doc, parent);
        return target(doc, parent, siblings, siblings.indexOf(container) + (nearEnd ? 1 : 0), axis);
    }

    if (!accepts(container)) return null;

    const children = childBlocks(doc, container);
    const axis = container ? axisOf(container) : 'y';
    const index = children.findIndex((child) => {
        const rect = child.getBoundingClientRect();
        return axis === 'y'
            ? y < rect.top + rect.height / 2
            : y < rect.top || (y <= rect.bottom && x < rect.left + rect.width / 2);
    });

    return target(doc, container, children, index === -1 ? children.length : index, axis);
}

function target(doc: Document, container: Element | null, children: Element[], index: number, axis: Axis): DropTarget {
    const parentId = blockId(container);

    if (children.length === 0) {
        const rect = (container ?? doc.body).getBoundingClientRect();
        return {
            parentId,
            index: 0,
            indicator: { kind: 'box', left: rect.left, top: rect.top, width: rect.width, height: rect.height },
        };
    }

    const after = index >= children.length;
    const rect = (children[after ? children.length - 1 : index] as Element).getBoundingClientRect();

    if (axis === 'y') {
        return {
            parentId,
            index,
            indicator: {
                kind: 'line',
                left: rect.left,
                top: (after ? rect.bottom : rect.top) - 1,
                width: rect.width,
                height: 3,
            },
        };
    }

    return {
        parentId,
        index,
        indicator: {
            kind: 'line',
            left: (after ? rect.right : rect.left) - 1,
            top: rect.top,
            width: 3,
            height: rect.height,
        },
    };
}
