import { Editor } from '@tiptap/react';
import { useEffect, useLayoutEffect, useRef } from 'react';

import type { PreparedBlock } from '@/blocks/document';
import { blockComponent } from '@/blocks/render';

import { fromEditor, type RichTextDoc, toEditor } from './rich-text';
import { richTextExtensions } from './rich-text-editor';

export type Point = { x: number; y: number };

const attributes = (block: PreparedBlock) => ({ 'data-block': block.id, className: `pb-${block.type} pb-editing` });

function placeCaret(doc: Document, element: HTMLElement, point: Point | null) {
    const selection = doc.getSelection();
    const range = point ? doc.caretRangeFromPoint?.(point.x, point.y) : null;
    if (!selection) return;

    if (range && element.contains(range.startContainer)) {
        selection.removeAllRanges();
        selection.addRange(range);
    } else {
        selection.selectAllChildren(element);
        selection.collapseToEnd();
    }
}

/**
 * Types straight into a heading or button on the canvas. The block keeps the props it had when editing
 * started, so React never rewrites the text under the caret; it renders afresh once editing ends.
 */
export function InlineText({
    doc,
    block,
    point,
    onChange,
    onDone,
}: {
    doc: Document;
    block: PreparedBlock;
    point: Point | null;
    onChange: (text: string) => void;
    onDone: () => void;
}) {
    const frozen = useRef(block.props);
    const Component = blockComponent(block.type);
    const callbacks = useRef({ onChange, onDone });
    callbacks.current = { onChange, onDone };

    useLayoutEffect(() => {
        const element = doc.querySelector<HTMLElement>(`[data-block="${block.id}"]`);
        if (!element) return;

        element.contentEditable = 'plaintext-only';
        if (element.contentEditable !== 'plaintext-only') element.contentEditable = 'true';
        element.focus();
        placeCaret(doc, element, point);

        const input = () => callbacks.current.onChange(element.textContent ?? '');
        const keydown = (event: KeyboardEvent) => {
            if (event.key === 'Enter' || event.key === 'Escape') {
                event.preventDefault();
                callbacks.current.onDone();
            }
        };
        element.addEventListener('input', input);
        element.addEventListener('keydown', keydown);

        return () => {
            element.removeEventListener('input', input);
            element.removeEventListener('keydown', keydown);
            element.removeAttribute('contenteditable');
        };
        // Editing starts once per mount, at the point that was clicked.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [block.id]);

    return Component ? <Component props={frozen.current} attributes={attributes(block)} /> : null;
}

/**
 * Edits a text block's rich text in place. TipTap mounts inside the preview frame, so selection and input
 * belong to the frame's document; the formatting toolbar is drawn over the canvas by the editor.
 */
export function InlineRichText({
    block,
    value,
    point,
    onChange,
    onDone,
    onEditor,
}: {
    block: PreparedBlock;
    value: RichTextDoc | undefined;
    point: Point | null;
    onChange: (value: RichTextDoc) => void;
    onDone: () => void;
    onEditor: (editor: Editor | null) => void;
}) {
    const host = useRef<HTMLDivElement>(null);
    const editor = useRef<Editor | null>(null);
    const callbacks = useRef({ onChange, onDone });
    callbacks.current = { onChange, onDone };

    useLayoutEffect(() => {
        if (!host.current) return;

        const instance = new Editor({
            element: host.current,
            extensions: richTextExtensions(),
            content: toEditor(value),
            onUpdate: ({ editor: updated }) => callbacks.current.onChange(fromEditor(updated.getJSON())),
            editorProps: {
                handleKeyDown: (_view, event) => {
                    if (event.key !== 'Escape') return false;
                    callbacks.current.onDone();
                    return true;
                },
            },
        });
        editor.current = instance;
        onEditor(instance);

        const position = point ? instance.view.posAtCoords({ left: point.x, top: point.y }) : null;
        instance.commands.focus(position?.pos ?? 'end');

        return () => {
            onEditor(null);
            editor.current = null;
            instance.destroy();
        };
        // The editor is created once; later values arrive through the effect below.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [block.id]);

    // Undo, redo and the settings panel change the value from outside.
    useEffect(() => {
        const instance = editor.current;
        if (instance && JSON.stringify(fromEditor(instance.getJSON())) !== JSON.stringify(value)) {
            instance.commands.setContent(toEditor(value), { emitUpdate: false });
        }
    }, [value]);

    return <div ref={host} {...{ 'data-block': block.id, className: `pb-${block.type} pb-editing` }} />;
}
