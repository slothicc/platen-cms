import { Head, Link, router } from '@inertiajs/react';
import {
    ArrowLeft,
    CircleAlert,
    CloudCheck,
    CloudOff,
    Eye,
    LayoutGrid,
    ListTree,
    LoaderCircle,
    PanelLeft,
    PanelRight,
    Plus,
    Redo2,
    RefreshCw,
    Settings2,
    Undo2,
} from 'lucide-react';
import {
    type DragEvent,
    type ReactNode,
    type RefObject,
    useCallback,
    useEffect,
    useMemo,
    useReducer,
    useRef,
    useState,
} from 'react';

import { knownValues } from '@/collections/record-fields';
import type { SchemaField } from '@/collections/schema';

import { pageRecord } from '@/blocks/binding';
import type { StyleObject } from '@/blocks/define';
import type { BlockNode } from '@/blocks/document';
import { BlockPreview, previewWidths, PreviewWidthPicker } from '@/components/block-preview';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { ResizeHandle, usePanelWidth } from '@/components/ui/resize-handle';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { Toaster } from '@/components/ui/toaster';
import { Tooltip, TooltipProvider } from '@/components/ui/tooltip';
import { blockName } from '@/editor/block-meta';
import { BlockLibrary } from '@/editor/block-library';
import { BlockPicker } from '@/editor/block-picker';
import { Canvas, type Editing } from '@/editor/canvas';
import { drag, type DragPayload } from '@/editor/drag';
import { editorReducer, initialState } from '@/editor/history';
import { RelationOptionsProvider, type RelationOptions } from '@/editor/form-controls';
import { Inspector } from '@/editor/inspector';
import { LinkTargetsProvider } from '@/editor/link-picker';
import { anchorsIn, type LinkablePage } from '@/editor/links';
import { Outline } from '@/editor/outline';
import { PagePanel } from '@/editor/page-panel';
import type { Device } from '@/editor/responsive';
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
import { HandoverDialog } from '@/locking/handover-dialog';
import type { LockState } from '@/locking/heartbeat';
import { LockBanner } from '@/locking/lock-banner';
import { useHeldLock, useWatchedLock } from '@/locking/use-edit-lock';
import type { PageDocument } from '@/types';

type Props = {
    page: PageDocument;
    draft: { id: number; number: number; content: PageContent };
    workingCopy: { content: PageContent; updatedAt: string; editor: string | null; mine: boolean } | null;
    /** Whether this editor has the page, or who does. */
    lock: LockState;
    pages: LinkablePage[];
    /** The fields every page has, from the Pages collection. */
    fields: SchemaField[];
    relations: RelationOptions;
    can: { design: boolean };
};

export default function EditPage(props: Props) {
    return (
        <TooltipProvider>
            <Head title={`Editing ${props.page.title}`} />
            {props.lock.mine ? <HeldEditor {...props} /> : <ReadOnlyPage {...props} />}
            <Toaster />
        </TooltipProvider>
    );
}

/** The editor, for whoever holds the page's lock. It lives above the editor so saving a version keeps it. */
function HeldEditor(props: Props) {
    const lock = useHeldLock(props.page.id, 'page');
    const flush = useRef<() => Promise<void>>(async () => {});

    return (
        <>
            {/* Saving a version moves the draft on: start again from it, with a fresh history. */}
            <Editor key={props.draft.id} {...props} flushRef={flush} />
            <HandoverDialog
                request={lock.answering}
                noun="page"
                onChoose={(resolution) => lock.handOver(resolution, () => flush.current())}
                onClose={lock.dismiss}
            />
        </>
    );
}

type ErrorList = { field: string; message: string }[];

function Editor({
    page,
    draft,
    workingCopy,
    pages,
    fields,
    relations,
    can,
    flushRef,
}: Props & { flushRef: RefObject<() => Promise<void>> }) {
    const [state, dispatch] = useReducer(editorReducer, workingCopy?.content ?? draft.content, initialState);
    const { content, selectedId } = state;
    const [device, setDevice] = useState<Device>('desktop');
    const [editing, setEditing] = useState<Editing | null>(null);
    const [picking, setPicking] = useState<'selection' | 'end' | null>(null);
    const outlinePanel = usePanelWidth({ storageKey: 'platen.editor.left', initial: 288, min: 240, max: 480 });
    const settingsPanel = usePanelWidth({ storageKey: 'platen.editor.right', initial: 336, min: 280, max: 640 });
    const [saving, setSaving] = useState(false);
    const [panel, setPanel] = useState<'outline' | 'inspector' | null>(null);
    const [errors, setErrors] = useState<{ byBlock: Record<string, ErrorList>; page: ErrorList }>({
        byBlock: {},
        page: [],
    });
    const autosave = useAutosave(`/admin/pages/${page.id}/working-copy`, draft.id, content, true);
    const design = can.design;

    useEffect(() => {
        flushRef.current = autosave.flush;
    }, [flushRef, autosave.flush]);

    const changed = useMemo(() => JSON.stringify(content) !== JSON.stringify(draft.content), [content, draft.content]);
    const selected = selectedId ? findBlock(content.blocks, selectedId) : null;
    // Props can show the page's own values, and the canvas shows them as they're filled in...
    const binding = useMemo(() => ({ fields, editable: design }), [fields, design]);
    const scope = useMemo(
        () => ({ record: pageRecord(page, { fields: content.fields }), fields }),
        [page, content.fields, fields],
    );
    const linkTargets = useMemo(
        () => ({ pages, anchors: anchorsIn(content.blocks), currentPageId: page.id }),
        [pages, content.blocks, page.id],
    );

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
        if (picking === 'end' || !selected) {
            return { parent: null, index: content.blocks.length, label: 'at the end of the page' };
        }
        if (acceptsChildren(selected.type)) {
            return {
                parent: selected,
                index: selected.children?.length ?? 0,
                label: `inside ${blockName(selected.type)}`,
            };
        }
        const position = findPosition(content.blocks, selected.id);
        return {
            parent: position?.parent ?? null,
            index: (position?.index ?? content.blocks.length - 1) + 1,
            label: `after ${blockName(selected.type)}`,
        };
    }, [picking, selected, content.blocks]);

    const addBlock = (type: string) => {
        const block = createBlock(type);
        const parentId = insertion.parent && canContain(insertion.parent.type, type) ? insertion.parent.id : null;
        const index = parentId === (insertion.parent?.id ?? null) ? insertion.index : content.blocks.length;
        change((blocks) => insertBlock(blocks, parentId, index, block), { select: block.id });
        setPicking(null);
    };

    const dropBlock = (payload: DragPayload, target: { parentId: string | null; index: number }) => {
        if (payload.kind === 'new') {
            const block = createBlock(payload.type);
            change((blocks) => insertBlock(blocks, target.parentId, target.index, block), { select: block.id });
            return;
        }

        const from = findPosition(content.blocks, payload.id);
        const sameParent = (from?.parent?.id ?? null) === target.parentId;
        if (from && sameParent && (target.index === from.index || target.index === from.index + 1)) return;
        change((blocks) => moveBlock(blocks, payload.id, target.parentId, target.index), { select: payload.id });
    };

    const removeSelected = (id: string) =>
        change((blocks) => removeBlock(blocks, id), { select: selectedId === id ? null : selectedId });

    // Editing text on the canvas ends when another block is selected.
    useEffect(() => {
        setEditing((current) => (current && current.id !== selectedId ? null : current));
    }, [selectedId]);

    const saveVersion = (message: string) => {
        const submitted: PageContent = {
            ...content,
            fields: knownValues(fields, content.fields ?? {}),
            blocks: withoutEmptyStyles(content.blocks),
        };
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

    const shortcuts = useRef<(event: KeyboardEvent) => void>(() => {});
    shortcuts.current = (event: KeyboardEvent) => {
        const target = event.target as Element;
        const typing = target.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"])');
        const mod = event.metaKey || event.ctrlKey;
        // Menus, popovers and dialogs handle their own keys, such as Escape to close.
        if (
            event.defaultPrevented ||
            target.closest?.('[data-radix-popper-content-wrapper], [role="dialog"], [role="menu"]')
        ) {
            return;
        }

        if (event.key === 'Escape' && editing) {
            setEditing(null);
        } else if (typing) {
            return;
        } else if (mod && event.key.toLowerCase() === 'z') {
            event.preventDefault();
            dispatch({ type: event.shiftKey ? 'redo' : 'undo' });
        } else if (event.key === 'Escape') {
            select(null);
        } else if ((event.key === 'Delete' || event.key === 'Backspace') && selectedId && design) {
            event.preventDefault();
            removeSelected(selectedId);
        }
    };

    useEffect(() => {
        const listener = (event: KeyboardEvent) => shortcuts.current(event);
        window.addEventListener('keydown', listener);

        return () => window.removeEventListener('keydown', listener);
    }, []);

    const errorIds = new Set(Object.keys(errors.byBlock));
    const pageErrors = errors.page.filter(
        (error) => !error.field.startsWith('meta.') && !error.field.startsWith('fields.') && error.field !== 'template',
    );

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
            onRemove={removeSelected}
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
            onAnchor={(anchor, key) =>
                change((blocks) => updateBlock(blocks, selected.id, (block) => withField(block, 'anchor', anchor)), {
                    key,
                })
            }
            onStyle={(style: StyleObject | undefined, key) =>
                change((blocks) => updateBlock(blocks, selected.id, (block) => withField(block, 'style', style)), {
                    key,
                })
            }
            onTheme={(theme) =>
                change((blocks) => updateBlock(blocks, selected.id, (block) => withField(block, 'theme', theme)))
            }
            onEffects={(effects) =>
                change((blocks) => updateBlock(blocks, selected.id, (block) => withField(block, 'effects', effects)))
            }
            binding={binding}
            device={device}
            onDevice={setDevice}
        />
    ) : (
        <PagePanel
            page={page}
            content={content}
            design={design}
            fields={fields}
            errors={errors.page}
            onFields={(values, key) =>
                dispatch({ type: 'change', key, change: (current) => ({ ...current, fields: values }) })
            }
            onTemplate={(template) => dispatch({ type: 'change', change: (current) => ({ ...current, template }) })}
            onMeta={(meta, key) => dispatch({ type: 'change', key, change: (current) => ({ ...current, meta }) })}
            onTheme={(theme) =>
                dispatch({
                    type: 'change',
                    change: ({ theme: _previous, ...current }) => (theme ? { ...current, theme } : current),
                })
            }
        />
    );

    return (
        <LinkTargetsProvider value={linkTargets}>
            <RelationOptionsProvider value={relations}>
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
                            <PreviewWidthPicker value={device} onChange={setDevice} />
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
                            Someone saved a newer version of this page while you were editing. Reload to carry on from
                            it.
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
                                'relative shrink-0 border-r bg-surface',
                                panel === 'outline' ? 'absolute inset-y-0 left-0 z-20 shadow-xl' : 'hidden lg:block',
                            )}
                            style={{ width: outlinePanel.width }}
                        >
                            <Tabs defaultValue={design ? 'blocks' : 'outline'} className="flex h-full flex-col">
                                <TabsList className="shrink-0">
                                    {design && (
                                        <TabsTrigger value="blocks">
                                            <LayoutGrid />
                                            Blocks
                                        </TabsTrigger>
                                    )}
                                    <TabsTrigger value="outline">
                                        <ListTree />
                                        Outline
                                    </TabsTrigger>
                                </TabsList>
                                {design && (
                                    <TabsContent value="blocks" className="min-h-0 flex-1 overflow-y-auto">
                                        <BlockLibrary onAdd={addBlock} />
                                    </TabsContent>
                                )}
                                <TabsContent value="outline" className="min-h-0 flex-1">
                                    {outline}
                                </TabsContent>
                            </Tabs>
                            <ResizeHandle panel={outlinePanel} edge="right" label="Resize the blocks panel" />
                        </aside>

                        <main
                            className="min-w-0 flex-1 overflow-y-auto bg-muted/60 p-3 sm:p-8"
                            onClick={(event) => event.target === event.currentTarget && select(null)}
                        >
                            {content.blocks.length === 0 ? (
                                <EmptyCanvas design={design} onAdd={() => setPicking('end')} onDrop={dropBlock} />
                            ) : (
                                <Canvas
                                    blocks={content.blocks}
                                    theme={content.theme}
                                    width={device}
                                    selectedId={selectedId}
                                    editing={editing}
                                    design={design}
                                    onSelect={select}
                                    onEdit={setEditing}
                                    onInlineChange={(id, prop, value) =>
                                        change(
                                            (blocks) =>
                                                updateBlock(blocks, id, (block) => ({
                                                    ...block,
                                                    props: { ...(block.props as object), [prop]: value },
                                                })),
                                            { key: `${id}.${prop}` },
                                        )
                                    }
                                    onDrop={dropBlock}
                                    onAdd={() => setPicking('selection')}
                                    onDuplicate={(id) => {
                                        const copy = duplicateBlock(content.blocks, id);
                                        change(() => copy.blocks, { select: copy.id });
                                    }}
                                    onRemove={removeSelected}
                                    onFrameKeyDown={(event) => shortcuts.current(event)}
                                    scope={scope}
                                    after={
                                        design && (
                                            <AddSection
                                                width={device}
                                                onAdd={() => setPicking('end')}
                                                onDrop={dropBlock}
                                            />
                                        )
                                    }
                                />
                            )}
                        </main>

                        <aside
                            className={cn(
                                'relative shrink-0 border-l bg-surface',
                                panel === 'inspector' ? 'absolute inset-y-0 right-0 z-20 shadow-xl' : 'hidden lg:block',
                            )}
                            style={{ width: settingsPanel.width }}
                        >
                            <div className="h-full overflow-y-auto">{inspector}</div>
                            <ResizeHandle panel={settingsPanel} edge="left" label="Resize the settings panel" />
                        </aside>
                    </div>

                    <BlockPicker
                        open={picking !== null}
                        onOpenChange={(open) => setPicking(open ? 'selection' : null)}
                        placement={insertion.label}
                        allowed={(type) => canContain(insertion.parent?.type ?? null, type)}
                        onPick={addBlock}
                    />
                </div>
            </RelationOptionsProvider>
        </LinkTargetsProvider>
    );
}

/** The page as its editor left it, for everyone else while someone has it open. */
function ReadOnlyPage({ page, draft, workingCopy, lock, fields }: Props) {
    const watched = useWatchedLock(page.id, lock);
    const [device, setDevice] = useState<Device>('desktop');
    const content = workingCopy?.content ?? draft.content;
    const scope = useMemo(() => ({ record: pageRecord(page, content), fields }), [page, content, fields]);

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
                        <Badge>
                            <Eye className="size-3" />
                            Read only
                        </Badge>
                    </div>
                    <p className="truncate text-xs text-muted-foreground">
                        {workingCopy
                            ? `Showing ${workingCopy.editor ? `${workingCopy.editor}'s` : 'the'} unsaved changes from ${formatDateTime(workingCopy.updatedAt)}`
                            : `Version ${draft.number}`}
                    </p>
                </div>
                <div className="ml-auto">
                    <PreviewWidthPicker value={device} onChange={setDevice} />
                </div>
            </header>

            <LockBanner
                className="m-3 mb-0"
                holder={watched.holder}
                noun="page"
                waiting={watched.waiting}
                asking={watched.asking}
                onAsk={() => void watched.ask()}
                onStart={watched.startEditing}
            />

            <main className="min-w-0 flex-1 overflow-y-auto bg-muted/60 p-3 sm:p-8">
                {content.blocks.length === 0 ? (
                    <div className="mx-auto max-w-md rounded-xl border border-dashed bg-surface px-6 py-16 text-center text-sm text-muted-foreground">
                        This page has no blocks yet.
                    </div>
                ) : (
                    <BlockPreview blocks={content.blocks} width={device} scope={scope} theme={content.theme} />
                )}
            </main>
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

function useDropZone(onDrop: (payload: DragPayload, target: { parentId: null; index: number }) => void, index: number) {
    const [over, setOver] = useState(false);

    return {
        over,
        handlers: {
            onDragOver: (event: DragEvent<HTMLElement>) => {
                if (drag.current) {
                    event.preventDefault();
                    setOver(true);
                }
            },
            onDragLeave: () => setOver(false),
            onDrop: (event: DragEvent<HTMLElement>) => {
                event.preventDefault();
                setOver(false);
                const payload = drag.current;
                drag.end();
                if (payload) onDrop(payload, { parentId: null, index });
            },
        },
    };
}

function AddSection({
    width,
    onAdd,
    onDrop,
}: {
    width: Device;
    onAdd: () => void;
    onDrop: (payload: DragPayload, target: { parentId: string | null; index: number }) => void;
}) {
    const zone = useDropZone(onDrop, Number.MAX_SAFE_INTEGER);

    return (
        <button
            type="button"
            onClick={onAdd}
            {...zone.handlers}
            className={cn(
                'mx-auto mt-4 flex h-20 max-w-full cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed text-sm text-muted-foreground transition-[width,colors] duration-300',
                'hover:border-primary/50 hover:text-foreground',
                zone.over && 'border-primary bg-primary/10 text-foreground',
            )}
            style={{ width: previewWidths[width].width }}
        >
            <Plus className="size-4" />
            Drag a block here, or click to add one at the end
        </button>
    );
}

function EmptyCanvas({
    design,
    onAdd,
    onDrop,
}: {
    design: boolean;
    onAdd: () => void;
    onDrop: (payload: DragPayload, target: { parentId: string | null; index: number }) => void;
}) {
    const zone = useDropZone(onDrop, 0);

    return (
        <div
            {...(design && zone.handlers)}
            className={cn(
                'mx-auto flex max-w-md flex-col items-center rounded-xl border border-dashed bg-surface px-6 py-16 text-center transition-colors',
                zone.over && 'border-primary bg-primary/10',
            )}
        >
            <h2 className="text-sm font-semibold">This page has no blocks yet</h2>
            <p className="mt-1 text-sm text-muted-foreground">
                {design
                    ? 'Drag a section here from the Blocks panel, or add one below.'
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
