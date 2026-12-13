import { type Editor, EditorContent, useEditor, useEditorState } from '@tiptap/react';
import { StarterKit } from '@tiptap/starter-kit';
import { Bold, Code, Italic, Link2, List, ListOrdered, type LucideIcon, Unlink } from 'lucide-react';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

import { fromEditor, type RichTextDoc, toEditor } from './rich-text';

type RichTextEditorProps = {
    id?: string;
    value: RichTextDoc | undefined;
    onChange: (value: RichTextDoc) => void;
    invalid?: boolean;
};

/** Formatted text limited to what the text block stores: paragraphs, lists, bold, italic, code and links. */
/** TipTap configured to produce only what the text block stores. */
export const richTextExtensions = () => [
    StarterKit.configure({
        heading: false,
        blockquote: false,
        codeBlock: false,
        horizontalRule: false,
        strike: false,
        underline: false,
        link: { openOnClick: false, autolink: true, defaultProtocol: 'https' },
    }),
];

export function RichTextEditor({ id, value, onChange, invalid }: RichTextEditorProps) {
    const editor = useEditor({
        immediatelyRender: false,
        extensions: richTextExtensions(),
        content: toEditor(value),
        editorProps: {
            attributes: {
                ...(id && { id }),
                class: 'prose-editor min-h-28 px-3 py-2 text-sm leading-relaxed focus:outline-none',
            },
        },
        onUpdate: ({ editor }) => onChange(fromEditor(editor.getJSON())),
    });

    // Undo and redo change the value from outside the editor.
    useEffect(() => {
        if (editor && JSON.stringify(fromEditor(editor.getJSON())) !== JSON.stringify(value)) {
            editor.commands.setContent(toEditor(value), { emitUpdate: false });
        }
    }, [editor, value]);

    return (
        <div
            className={cn(
                'overflow-hidden rounded-lg border border-input bg-surface shadow-xs transition-colors',
                'focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/20',
                invalid && 'border-destructive',
            )}
        >
            {editor && <Toolbar editor={editor} />}
            <EditorContent editor={editor} />
        </div>
    );
}

export function Toolbar({ editor }: { editor: Editor }) {
    const state = useEditorState({
        editor,
        selector: ({ editor }) => ({
            bold: editor.isActive('bold'),
            italic: editor.isActive('italic'),
            code: editor.isActive('code'),
            bulletList: editor.isActive('bulletList'),
            orderedList: editor.isActive('orderedList'),
            link: editor.isActive('link'),
            href: (editor.getAttributes('link').href as string | undefined) ?? '',
        }),
    });
    const [linking, setLinking] = useState(false);

    return (
        <div className="border-b bg-muted/40">
            <div className="flex items-center gap-0.5 px-1 py-1">
                <Tool
                    icon={Bold}
                    label="Bold"
                    active={state.bold}
                    onClick={() => editor.chain().focus().toggleBold().run()}
                />
                <Tool
                    icon={Italic}
                    label="Italic"
                    active={state.italic}
                    onClick={() => editor.chain().focus().toggleItalic().run()}
                />
                <Tool
                    icon={Code}
                    label="Code"
                    active={state.code}
                    onClick={() => editor.chain().focus().toggleCode().run()}
                />
                <span className="mx-1 h-4 w-px bg-border" />
                <Tool
                    icon={List}
                    label="Bulleted list"
                    active={state.bulletList}
                    onClick={() => editor.chain().focus().toggleBulletList().run()}
                />
                <Tool
                    icon={ListOrdered}
                    label="Numbered list"
                    active={state.orderedList}
                    onClick={() => editor.chain().focus().toggleOrderedList().run()}
                />
                <span className="mx-1 h-4 w-px bg-border" />
                <Tool icon={Link2} label="Link" active={state.link || linking} onClick={() => setLinking(!linking)} />
                {state.link && (
                    <Tool
                        icon={Unlink}
                        label="Remove link"
                        onClick={() => editor.chain().focus().extendMarkRange('link').unsetLink().run()}
                    />
                )}
            </div>
            {linking && (
                <LinkForm
                    initial={state.href}
                    onCancel={() => setLinking(false)}
                    onApply={(href, newTab) => {
                        editor
                            .chain()
                            .focus()
                            .extendMarkRange('link')
                            .setLink({ href, target: newTab ? '_blank' : null })
                            .run();
                        setLinking(false);
                    }}
                />
            )}
        </div>
    );
}

const safeHref = /^(https?:\/\/|mailto:|tel:|\/|#)/;

function LinkForm({
    initial,
    onApply,
    onCancel,
}: {
    initial: string;
    onApply: (href: string, newTab: boolean) => void;
    onCancel: () => void;
}) {
    const [href, setHref] = useState(initial);
    const [newTab, setNewTab] = useState(false);
    const valid = safeHref.test(href.trim());

    return (
        <form
            className="grid gap-2 border-t px-2 py-2"
            onSubmit={(event) => {
                event.preventDefault();
                event.stopPropagation();
                if (valid) {
                    onApply(href.trim(), newTab);
                }
            }}
        >
            <Input
                autoFocus
                value={href}
                onChange={(event) => setHref(event.target.value)}
                onKeyDown={(event) => event.key === 'Escape' && onCancel()}
                placeholder="https://… or /about"
                aria-label="Link address"
                aria-invalid={href !== '' && !valid}
                className="h-8"
            />
            <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-[13px] text-muted-foreground">
                    <input type="checkbox" checked={newTab} onChange={(event) => setNewTab(event.target.checked)} />
                    Open in a new tab
                </label>
                <div className="flex gap-1.5">
                    <Button size="sm" variant="ghost" onClick={onCancel}>
                        Cancel
                    </Button>
                    <Button size="sm" type="submit" disabled={!valid}>
                        Apply
                    </Button>
                </div>
            </div>
        </form>
    );
}

function Tool({
    icon: Icon,
    label,
    active = false,
    onClick,
}: {
    icon: LucideIcon;
    label: string;
    active?: boolean;
    onClick: () => void;
}) {
    return (
        <button
            type="button"
            aria-label={label}
            aria-pressed={active}
            title={label}
            onMouseDown={(event) => event.preventDefault()}
            onClick={onClick}
            className={cn(
                'inline-flex size-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors',
                'hover:bg-border/60 hover:text-foreground',
                active && 'bg-surface text-foreground shadow-xs',
            )}
        >
            <Icon className="size-3.5" />
        </button>
    );
}
