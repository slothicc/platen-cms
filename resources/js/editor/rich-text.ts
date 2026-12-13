import type { JSONContent } from '@tiptap/react';

/** ProseMirror JSON in the shape the text block stores. */
export type RichTextDoc = { type: 'doc'; content: StoredNode[] };
type StoredNode = { type: string; text?: string; marks?: StoredMark[]; content?: StoredNode[] };
type StoredMark = { type: 'bold' | 'italic' | 'code' } | { type: 'link'; attrs: { href: string; newTab?: boolean } };

const blockNodes = new Set(['paragraph', 'bulletList', 'orderedList', 'listItem']);
const safeHref = /^(https?:\/\/|mailto:|tel:|\/|#)/;

function storedMark(mark: NonNullable<JSONContent['marks']>[number]): StoredMark | null {
    switch (mark.type) {
        case 'bold':
        case 'italic':
        case 'code':
            return { type: mark.type };
        case 'link': {
            const href = String(mark.attrs?.href ?? '');
            if (!safeHref.test(href)) {
                return null;
            }
            return { type: 'link', attrs: { href, ...(mark.attrs?.target === '_blank' && { newTab: true }) } };
        }
        default:
            return null;
    }
}

function storedNode(node: JSONContent): StoredNode | null {
    if (node.type === 'text') {
        if (!node.text) {
            return null;
        }
        const marks = (node.marks ?? []).map(storedMark).filter((mark) => mark !== null);
        return { type: 'text', text: node.text, ...(marks.length > 0 && { marks }) };
    }

    if (node.type === 'hardBreak') {
        return { type: 'hardBreak' };
    }

    if (!node.type || !blockNodes.has(node.type)) {
        return null;
    }

    const content = (node.content ?? []).map(storedNode).filter((child) => child !== null);

    if (node.type !== 'paragraph' && content.length === 0) {
        return null;
    }

    return { type: node.type, ...(content.length > 0 && { content }) };
}

/** Keeps only what the text block's schema allows, dropping editor-only attributes. */
export function fromEditor(doc: JSONContent): RichTextDoc {
    return { type: 'doc', content: (doc.content ?? []).map(storedNode).filter((node) => node !== null) };
}

function editorNode(node: StoredNode): JSONContent {
    return {
        type: node.type,
        ...(node.text !== undefined && { text: node.text }),
        ...(node.marks && {
            marks: node.marks.map((mark) =>
                mark.type === 'link'
                    ? { type: 'link', attrs: { href: mark.attrs.href, target: mark.attrs.newTab ? '_blank' : null } }
                    : { type: mark.type },
            ),
        }),
        ...(node.content && { content: node.content.map(editorNode) }),
    };
}

export function toEditor(doc: RichTextDoc | undefined): JSONContent {
    const content = doc?.content?.length ? doc.content.map(editorNode) : [{ type: 'paragraph' }];

    return { type: 'doc', content };
}
