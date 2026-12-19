import {
    Blocks,
    Heading,
    Image,
    Layers,
    LayoutGrid,
    type LucideIcon,
    Minus,
    MousePointerClick,
    MoveVertical,
    Pilcrow,
    PlaySquare,
    RectangleHorizontal,
    Rows3,
    Shapes,
    Square,
    SquareDashed,
    Star,
} from 'lucide-react';

import type { BlockNode } from '@/blocks/document';
import { findBlock as findDefinition } from '@/blocks/registry';

const icons: Record<string, LucideIcon> = {
    section: RectangleHorizontal,
    container: Square,
    stack: Rows3,
    grid: LayoutGrid,
    layer: Layers,
    spacer: MoveVertical,
    divider: Minus,
    heading: Heading,
    text: Pilcrow,
    media: Image,
    button: MousePointerClick,
    icon: Star,
    shape: Shapes,
    embed: PlaySquare,
    pattern: Blocks,
};

export function blockIcon(type: string) {
    return icons[type] ?? SquareDashed;
}

export function blockName(type: string) {
    return findDefinition(type)?.name ?? type;
}

function firstText(node: unknown): string | null {
    if (!node || typeof node !== 'object') {
        return null;
    }
    const { text, content } = node as { text?: unknown; content?: unknown };
    if (typeof text === 'string') {
        return text;
    }

    return Array.isArray(content) ? (content.map(firstText).find(Boolean) ?? null) : null;
}

/** A short hint of what's in a block, for the outline: a heading's text, a button's label... */
export function blockSummary(block: BlockNode): string | null {
    const props = (block.props ?? {}) as Record<string, unknown>;

    for (const key of ['text', 'label', 'name', 'title']) {
        if (typeof props[key] === 'string' && props[key]) {
            return props[key];
        }
    }

    return firstText(props.content);
}
