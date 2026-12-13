import { Head, Link, router } from '@inertiajs/react';
import {
    ArrowLeft,
    CircleAlert,
    CloudCheck,
    CloudOff,
    LoaderCircle,
    PanelLeft,
    PanelRight,
    Redo2,
    RefreshCw,
    Settings2,
    Undo2,
} from 'lucide-react';
import { type ReactNode, useCallback, useEffect, useMemo, useReducer, useState } from 'react';

import type { StyleObject } from '@/blocks/define';
import type { BlockNode } from '@/blocks/document';
import { BlockPreview, type PreviewWidth, PreviewWidthPicker } from '@/components/block-preview';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Textarea } from '@/components/ui/textarea';
import { Toaster } from '@/components/ui/toaster';
import { Tooltip, TooltipProvider } from '@/components/ui/tooltip';
import { blockName } from '@/editor/block-meta';
import { BlockPicker } from '@/editor/block-picker';
import { editorReducer, initialState } from '@/editor/history';
import { Inspector } from '@/editor/inspector';
import { Outline } from '@/editor/outline';
import { PagePanel } from '@/editor/page-panel';
import {
    acceptsChildren,
    canContain,
    createBlock,
    duplicateBlock,
    errorsByBlock,
    findBlock,
    findPosition,
    insertBlock,
    moveBlock,
    type PageContent,
    removeBlock,
    updateBlock,
    withField,
    withoutEmptyStyles,
} from '@/editor/tree';
import { type SaveStatus, useAutosave } from '@/editor/use-autosave';
import { cn, formatDateTime } from '@/lib/utils';
import type { PageDocument } from '@/types';

type Props = {
    page: PageDocument;
    draft: { id: number; number: number; content: PageContent };
    workingCopy: { content: PageContent; updatedAt: string; editor: string | null; mine: boolean } | null;
    can: { design: boolean };
};

export default function EditPage(props: Props) {
    return (
        <TooltipProvider>
            <Head title={`Editing ${props.page.title}`} />
            {/* Saving a version moves the draft on: start again from it, with a fresh history. */}
            <Editor key={props.draft.id} {...props} />
            <Toaster />
        </TooltipProvider>
    );
}

type ErrorList = { field: string; message: string }[];

function Editor({ page, draft, workingCopy, can }: Props) {
    const [state, dispatch] = useReducer(editorReducer, workingCopy?.content ?? draft.content, initialState);
    const { content, selectedId } = state;
    const [width, setWidth] = useState<PreviewWidth>('desktop');
    const [picking, setPicking] = useState(false);
    const [saving, setSaving] = useState(false);
    const [panel, setPanel] = useState<'outline' | 'inspector' | null>(null);
    const [errors, setErrors] = useState<{ byBlock: Record<string, ErrorList>; page: ErrorList }>({
        byBlock: {},
        page: [],
    });
    const autosave = useAutosave(`/admin/pages/${page.id}/working-copy`, draft.id, content, true);
    const design = can.design;

    const changed = useMemo(() => JSON.stringify(content) !== JSON.stringify(draft.content), [content, draft.content]);
    const selected = selectedId ? findBlock(content.blocks, selectedId) : null;

    const change = useCallback(
        (update: (blocks: BlockNode[]) => BlockNode[], options: { key?: string; select?: string | null } = {}) =>
            dispatch({
                type: 'change',
                change: (current) => ({ ...current, blocks: update(current.blocks) }),
                ...options,
            }),
        [],
    );
    const select = useCallback((id: string | null) => dispatch({ type: 'select', id }), []);

    // Where a new block goes: inside the selected block if it takes children, otherwise just after it.
    const insertion = useMemo(() => {
        if (selected && acceptsChildren(selected.type)) {
            return {
                parent: selected,
                index: selected.children?.length ?? 0,
                label: `inside ${blockName(selected.type)}`,
            };
        }
        if (selected) {
            const position = findPosition(content.blocks, selected.id);
            return {
                parent: position?.parent ?? null,
                index: (position?.index ?? content.blocks.length - 1) + 1,
                label: `after ${blockName(selected.type)}`,
            };
        }
        return { parent: null, index: content.blocks.length, label: 'at the end of the page' };
    }, [selected, content.blocks]);

    const addBlock = (type: string) => {
        const block = createBlock(type);
        change((blocks) => insertBlock(blocks, insertion.parent?.id ?? null, insertion.index, block), {
            select: block.id,
        });
        setPicking(false);
    };

    const saveVersion = (message: string) => {
        const submitted: PageContent = { ...content, blocks: withoutEmptyStyles(content.blocks) };
        router.post(
            `/admin/pages/${page.id}/revisions`,
            { base_revision_id: draft.id, content: submitted as never, message },
            {
                preserveScroll: true,
                onStart: () => setSaving(true),
                onFinish: () => setSaving(false),
                onSuccess: () => setErrors({ byBlock: {}, page: [] }),
                onError: (failed) => {
                    const grouped = errorsByBlock(submitted.blocks, failed as Record<string, string>);
                    setErrors({ byBlock: grouped.byBlock, page: [...grouped.page, ...otherErrors(failed)] });
                },
            },
        );
    };

    useEffect(() => {
        const shortcuts = (event: KeyboardEvent) => {
            const target = event.target as HTMLElement;
            const typing = target.closest('input, textarea, select, [contenteditable="true"]');
            const mod = event.metaKey || event.ctrlKey;

            if (mod && event.key.toLowerCase() === 'z' && !typing) {
                event.preventDefault();
                dispatch({ type: event.shiftKey ? 'redo' : 'undo' });
            } else if (event.key === 'Escape' && !typing) {
                select(null);
            }
        };
        window.addEventListener('keydown', shortcuts);

        return () => window.removeEventListener('keydown', shortcuts);
    }, [select]);

    const errorIds = new Set(Object.keys(errors.byBlock));
    const pageErrors = errors.page.filter((error) => !error.field.startsWith('meta.') && error.field !== 'template');

    const outline = (
        <Outline
            blocks={content.blocks}
            selectedId={selectedId}
            errorIds={errorIds}
            locked={!design}
            onSelect={(id) => {
                select(id);
                setPanel(null);
            }}
            onMove={(id, target) => change((blocks) => moveBlock(blocks, id, target.parentId, target.index))}
            onDuplicate={(id) => {
                const copy = duplicateBlock(content.blocks, id);
                change(() => copy.blocks, { select: copy.id });
            }}
            onRemove={(id) =>
                change((blocks) => removeBlock(blocks, id), { select: selectedId === id ? null : selectedId })
            }
            onAdd={() => setPicking(true)}
        />
    );

    const inspector = selected ? (
        <Inspector
            key={selected.id}
            block={selected}
            design={design}
            errors={errors.byBlock[selected.id] ?? []}
            onProps={(props, key) =>
                change((blocks) => updateBlock(blocks, selected.id, (block) => ({ ...block, props })), { key })
            }
            onVariant={(variant) =>
                change((blocks) => updateBlock(blocks, selected.id, (block) => withField(block, 'variant', variant)))
            }
            onStyle={(style: StyleObject | undefined, key) =>
                change((blocks) => updateBlock(blocks, selected.id, (block) => withField(block, 'style', style)), {
                    key,
                })
            }
        />
    ) : (
        <PagePanel
            page={page}
            content={content}
            design={design}
            errors={errors.page}
            onTemplate={(template) => dispatch({ type: 'change', change: (current) => ({ ...current, template }) })}
            onMeta={(meta, key) => dispatch({ type: 'change', key, change: (current) => ({ ...current, meta }) })}
        />
    );

    return (
        <div className="flex h-dvh flex-col bg-background text-foreground">
            <header className="flex h-14 shrink-0 items-center gap-2 border-b bg-surface px-2 sm:px-3">
                <Tooltip label="Back to the page">
                    <Button asChild variant="ghost" size="icon" aria-label="Back to the page">
                        <Link href={`/admin/pages/${page.id}`}>
                            <ArrowLeft />
                        </Link>
                    </Button>
                </Tooltip>
                <div className="min-w-0">
                    <div className="flex items-center gap-2">
                        <h1 className="truncate text-sm font-semibold">{page.title}</h1>
                        {!design && (
                            <Tooltip label="Your role can change text and settings, but not the layout or styling.">
                                <Badge>Content mode</Badge>
                            </Tooltip>
                        )}
                    </div>
                    <SaveState
                        status={autosave.status}
                        changed={changed}
                        draft={draft.number}
                        onRetry={autosave.flush}
                    />
                </div>

                <div className="ml-auto flex items-center gap-1">
                    <PreviewWidthPicker value={width} onChange={setWidth} />
                    <span className="mx-1 hidden h-5 w-px bg-border sm:block" />
                    <Tooltip label="Undo">
                        <Button
                            variant="ghost"
                            size="icon"
                            aria-label="Undo"
                            disabled={state.past.length === 0}
                            onClick={() => dispatch({ type: 'undo' })}
                        >
                            <Undo2 />
                        </Button>
                    </Tooltip>
                    <Tooltip label="Redo">
                        <Button
                            variant="ghost"
                            size="icon"
                            aria-label="Redo"
                            disabled={state.future.length === 0}
                            onClick={() => dispatch({ type: 'redo' })}
                        >
                            <Redo2 />
                        </Button>
                    </Tooltip>
                    <Tooltip label="Page settings">
                        <Button
                            variant="ghost"
                            size="icon"
                            aria-label="Page settings"
                            className="hidden lg:inline-flex"
                            onClick={() => select(null)}
                        >
                            <Settings2 />
                        </Button>
                    </Tooltip>
                    <Button
                        variant="ghost"
                        size="icon"
                        aria-label="Show outline"
                        className="lg:hidden"
                        onClick={() => setPanel(panel === 'outline' ? null : 'outline')}
                    >
                        <PanelLeft />
                    </Button>
                    <Button
                        variant="ghost"
                        size="icon"
                        aria-label="Show settings"
                        className="lg:hidden"
                        onClick={() => setPanel(panel === 'inspector' ? null : 'inspector')}
                    >
                        <PanelRight />
                    </Button>
                    <SaveVersionDialog
                        disabled={!changed || autosave.status === 'conflict'}
                        saving={saving}
                        onSave={saveVersion}
                    />
                </div>
            </header>

            {workingCopy && !workingCopy.mine && (
                <Alert className="m-3 mb-0">
                    {workingCopy.editor ?? 'Someone'} was editing this page and left unsaved changes,{' '}
                    {formatDateTime(workingCopy.updatedAt)}. You're carrying on from them.
                </Alert>
            )}
            {autosave.status === 'conflict' && (
                <Alert tone="error" className="m-3 mb-0">
                    Someone saved a newer version of this page while you were editing. Reload to carry on from it.
                    <Button size="sm" variant="outline" className="ml-3" onClick={() => router.reload()}>
                        <RefreshCw />
                        Reload
                    </Button>
                </Alert>
            )}
            {pageErrors.length > 0 && (
                <Alert tone="error" className="m-3 mb-0">
                    {pageErrors.map((error) => error.message).join(' ')}
                </Alert>
            )}

            <div className="relative flex min-h-0 flex-1">
                <aside
                    className={cn(
                        'w-72 shrink-0 border-r bg-surface',
                        panel === 'outline' ? 'absolute inset-y-0 left-0 z-20 shadow-xl' : 'hidden lg:block',
                    )}
                >
                    {outline}
                </aside>

                <main
                    className="min-w-0 flex-1 overflow-y-auto bg-muted/60 p-3 sm:p-6"
                    onClick={(event) => event.target === event.currentTarget && select(null)}
                >
                    {content.blocks.length === 0 ? (
                        <EmptyCanvas design={design} onAdd={() => setPicking(true)} />
                    ) : (
                        <BlockPreview blocks={content.blocks} width={width} selectedId={selectedId} onSelect={select} />
                    )}
                </main>

                <aside
                    className={cn(
                        'w-80 shrink-0 overflow-y-auto border-l bg-surface',
                        panel === 'inspector' ? 'absolute inset-y-0 right-0 z-20 shadow-xl' : 'hidden lg:block',
                    )}
                >
                    {inspector}
                </aside>
            </div>

            <BlockPicker
                open={picking}
                onOpenChange={setPicking}
                placement={insertion.label}
                allowed={(type) => canContain(insertion.parent?.type ?? null, type)}
                onPick={addBlock}
            />
        </div>
    );
}

function otherErrors(errors: Record<string, string>): ErrorList {
    return Object.entries(errors)
        .filter(([field]) => !field.startsWith('content.'))
        .map(([field, message]) => ({ field, message }));
}

function SaveState({
    status,
    changed,
    draft,
    onRetry,
}: {
    status: SaveStatus;
    changed: boolean;
    draft: number;
    onRetry: () => void;
}) {
    const states: Record<SaveStatus, { icon: ReactNode; label: string }> = {
        saved: {
            icon: <CloudCheck />,
            label: changed ? 'Changes kept · not yet saved as a version' : `Up to date with version ${draft}`,
        },
        unsaved: { icon: <LoaderCircle className="animate-spin" />, label: 'Keeping your changes…' },
        saving: { icon: <LoaderCircle className="animate-spin" />, label: 'Keeping your changes…' },
        error: { icon: <CloudOff />, label: "Couldn't keep your latest changes." },
        conflict: { icon: <CircleAlert />, label: 'A newer version exists' },
    };
    const { icon, label } = states[status];

    return (
        <p
            className={cn(
                'flex items-center gap-1 text-xs text-muted-foreground [&_svg]:size-3',
                (status === 'error' || status === 'conflict') && 'text-destructive',
            )}
            aria-live="polite"
        >
            {icon}
            <span className="truncate">{label}</span>
            {status === 'error' && (
                <button
                    type="button"
                    onClick={onRetry}
                    className="cursor-pointer font-medium underline underline-offset-2"
                >
                    Try again
                </button>
            )}
        </p>
    );
}

function SaveVersionDialog({
    disabled,
    saving,
    onSave,
}: {
    disabled: boolean;
    saving: boolean;
    onSave: (message: string) => void;
}) {
    const [open, setOpen] = useState(false);
    const [message, setMessage] = useState('');

    return (
        <Dialog
            open={open}
            onOpenChange={setOpen}
            title="Save a version"
            description="Adds your changes to the page's history. Publishing comes later, so the live site doesn't change."
            trigger={
                <Button disabled={disabled} className="ml-1">
                    Save version
                </Button>
            }
        >
            <form
                className="grid gap-5"
                onSubmit={(event) => {
                    event.preventDefault();
                    onSave(message);
                    setOpen(false);
                    setMessage('');
                }}
            >
                <Field label="What changed?" hint="Optional. A short note helps when looking back through the history.">
                    {(control) => (
                        <Textarea
                            {...control}
                            autoFocus
                            rows={2}
                            maxLength={255}
                            value={message}
                            onChange={(event) => setMessage(event.target.value)}
                            placeholder="e.g. Rewrote the introduction"
                        />
                    )}
                </Field>
                <div className="flex justify-end gap-3">
                    <DialogClose asChild>
                        <Button variant="outline">Cancel</Button>
                    </DialogClose>
                    <Button type="submit" disabled={saving}>
                        Save version
                    </Button>
                </div>
            </form>
        </Dialog>
    );
}

function EmptyCanvas({ design, onAdd }: { design: boolean; onAdd: () => void }) {
    return (
        <div className="mx-auto flex max-w-md flex-col items-center rounded-xl border border-dashed bg-surface px-6 py-16 text-center">
            <h2 className="text-sm font-semibold">This page has no blocks yet</h2>
            <p className="mt-1 text-sm text-muted-foreground">
                {design
                    ? 'Start with a section, then fill it with headings, text and buttons.'
                    : 'Ask an editor to lay out this page.'}
            </p>
            {design && (
                <Button className="mt-5" onClick={onAdd}>
                    Add a block
                </Button>
            )}
        </div>
    );
}
