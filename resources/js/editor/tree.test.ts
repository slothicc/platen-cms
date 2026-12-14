import { expect, test } from 'vite-plus/test';

import type { BlockNode } from '../blocks/document.ts';
import { editorReducer, initialState } from './history.ts';
import { fromEditor, toEditor } from './rich-text.ts';
import {
    canContain,
    createBlock,
    duplicateBlock,
    errorsByBlock,
    findBlock,
    moveBlock,
    type PageContent,
    removeBlock,
} from './tree.ts';

const ids = (blocks: BlockNode[]): unknown[] =>
    blocks.map((block) => (block.children ? [block.id, ids(block.children)] : block.id));

const tree: BlockNode[] = [
    {
        id: 's',
        type: 'section',
        children: [
            {
                id: 'c',
                type: 'container',
                children: [
                    { id: 'h', type: 'heading' },
                    { id: 't', type: 'text' },
                ],
            },
        ],
    },
    { id: 'b', type: 'button' },
];

test('new blocks start from their starter with unique ids', () => {
    const section = createBlock('section');

    expect(section.children?.[0]?.type).toBe('container');
    expect(section.children?.[0]?.children?.[0]).toMatchObject({ type: 'heading', props: { text: 'Section heading' } });
    expect(createBlock('heading').id).not.toBe(createBlock('heading').id);
});

test('moving within the same parent accounts for the block leaving its old place', () => {
    expect(ids(moveBlock(tree, 'h', 'c', 2))).toEqual([['s', [['c', ['t', 'h']]]], 'b']);
    expect(ids(moveBlock(tree, 't', 'c', 0))).toEqual([['s', [['c', ['t', 'h']]]], 'b']);
});

test('blocks move between parents and to the top level', () => {
    expect(ids(moveBlock(tree, 'b', 'c', 1))).toEqual([['s', [['c', ['h', 'b', 't']]]]]);
    expect(ids(moveBlock(tree, 'h', null, 0))).toEqual(['h', ['s', [['c', ['t']]]], 'b']);
});

test('a block cannot move into itself, its descendants, or a block that does not accept it', () => {
    expect(moveBlock(tree, 's', 'c', 0)).toBe(tree);
    expect(moveBlock(tree, 's', 's', 0)).toBe(tree);
    expect(moveBlock(tree, 'h', 'b', 0)).toBe(tree);
    expect(canContain('heading', 'text')).toBe(false);
    expect(canContain(null, 'text')).toBe(true);
});

test('duplicating copies the subtree with fresh ids right after the original', () => {
    const { blocks, id } = duplicateBlock(tree, 'c');
    const section = findBlock(blocks, 's');

    expect(section?.children?.map((child) => child.type)).toEqual(['container', 'container']);
    expect(section?.children?.[1]?.id).toBe(id);
    expect(section?.children?.[1]?.children?.[0]?.id).not.toBe('h');
});

test('duplicates leave anchors with the original, as they must be unique', () => {
    const anchored: BlockNode[] = [
        { id: 'a', type: 'section', anchor: 'pricing', children: [{ id: 'b', type: 'container', anchor: 'plans' }] },
    ];
    const { blocks, id } = duplicateBlock(anchored, 'a');
    const copy = findBlock(blocks, id ?? '');

    expect(copy?.anchor).toBeUndefined();
    expect(copy?.children?.[0]?.anchor).toBeUndefined();
    expect(findBlock(blocks, 'a')?.anchor).toBe('pricing');
});

test('removing takes the whole subtree', () => {
    expect(ids(removeBlock(tree, 'c'))).toEqual([['s', []], 'b']);
});

test('server errors are grouped by the block they point at', () => {
    const { byBlock, page } = errorsByBlock(tree, {
        'content.blocks.0.children.0.children.1.props.content': 'is invalid',
        'content.blocks.1.props.href': 'must be a link',
        'content.meta.title': 'is too long',
        title: 'is required',
    });

    expect(byBlock).toEqual({
        t: [{ field: 'props.content', message: 'is invalid' }],
        b: [{ field: 'props.href', message: 'must be a link' }],
    });
    expect(page).toEqual([{ field: 'meta.title', message: 'is too long' }]);
});

const content = (title: string): PageContent => ({
    schema_version: 1,
    template: 'default',
    meta: { title },
    blocks: [],
});

test('undo and redo walk the history, and typing in one field undoes as one step', () => {
    let state = initialState(content('A'));
    const setTitle = (title: string, key?: string) =>
        editorReducer(state, { type: 'change', key, change: (page) => ({ ...page, meta: { title } }) });

    state = setTitle('B', 'meta.title');
    state = setTitle('BC', 'meta.title');
    state = setTitle('X');
    expect(state.past.map((page) => page.meta.title)).toEqual(['A', 'BC']);

    state = editorReducer(state, { type: 'undo' });
    state = editorReducer(state, { type: 'undo' });
    expect(state.content.meta.title).toBe('A');

    state = editorReducer(state, { type: 'redo' });
    expect(state.content.meta.title).toBe('BC');
    expect(state.future).toHaveLength(1);
});

test('rich text keeps only what the text block stores', () => {
    const stored = fromEditor({
        type: 'doc',
        content: [
            {
                type: 'paragraph',
                attrs: { textAlign: 'left' },
                content: [
                    { type: 'text', text: 'Read ' },
                    {
                        type: 'text',
                        text: 'more',
                        marks: [
                            { type: 'link', attrs: { href: 'https://example.com', target: '_blank', rel: 'noopener' } },
                            { type: 'strike' },
                        ],
                    },
                    { type: 'text', text: 'bad', marks: [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }] },
                ],
            },
            { type: 'heading', content: [{ type: 'text', text: 'dropped' }] },
            { type: 'bulletList', content: [] },
        ],
    });

    expect(stored).toEqual({
        type: 'doc',
        content: [
            {
                type: 'paragraph',
                content: [
                    { type: 'text', text: 'Read ' },
                    {
                        type: 'text',
                        text: 'more',
                        marks: [{ type: 'link', attrs: { href: 'https://example.com', newTab: true } }],
                    },
                    { type: 'text', text: 'bad' },
                ],
            },
        ],
    });
    expect(fromEditor(toEditor(stored))).toEqual(stored);
});
