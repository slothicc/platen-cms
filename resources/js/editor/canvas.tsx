import type { Editor } from '@tiptap/react';
import { ArrowUpLeft, Copy, GripVertical, Plus, Trash2 } from 'lucide-react';
import { type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import { isBound } from '@/blocks/binding';
import { isParam } from '@/blocks/patterns';
import { useExpandedBlocks } from '@/blocks/patterns-context';
import type { BindingScope, BlockNode, PreparedBlock } from '@/blocks/document';
import { findBlock as findDefinition } from '@/blocks/registry';
import type { ThemeOverrides } from '@/blocks/tokens';
import { BlockPreview, type PreviewWidth } from '@/components/block-preview';
import { Tooltip } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

import { blockIcon, blockName } from './block-meta';
import { drag } from './drag';
import { type Box, type DropTarget, findDropTarget } from './drop-target';
import { InlineRichText, InlineText, type Point } from './inline-editors';
import type { RichTextDoc } from './rich-text';
import { Toolbar as RichTextToolbar } from './rich-text-editor';
import { findBlock, findPosition } from './tree';

export type Editing = { id: string; point: Point | null };

type CanvasProps = {
    blocks: BlockNode[];
    /** The page's token overrides. */
    theme?: ThemeOverrides;
    width: PreviewWidth;
    selectedId: string | null;
    editing: Editing | null;
    design: boolean;
    onSelect: (id: string | null) => void;
    onEdit: (editing: Editing | null) => void;
    onInlineChange: (id: string, prop: string, value: unknown) => void;
    onDrop: (payload: NonNullable<typeof drag.current>, target: { parentId: string | null; index: number }) => void;
    onAdd: (id: string) => void;
    onDuplicate: (id: string) => void;
    onRemove: (id: string) => void;
    onFrameKeyDown: (event: KeyboardEvent) => void;
    /** The page as the record its bound props show. */
    scope: BindingScope;
    after?: ReactNode;
};

const frameCss =
    '[data-block]{cursor:default}' +
    '.pb-editing{cursor:text;outline:none}' +
    '.ProseMirror{outline:none;white-space:pre-wrap;word-wrap:break-word}' +
    '.ProseMirror p.is-empty::before{content:attr(data-placeholder)}';

const rectOf = (doc: Document | null, id: string | null): Box | null => {
    const rect = id ? doc?.querySelector(`[data-block="${id}"]`)?.getBoundingClientRect() : null;
    return rect ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height } : null;
};

/**
 * The editor's canvas: the live preview with outlines, a toolbar on the selected block, drag-and-drop
 * targets and inline text editing. Overlays are drawn in the admin's document, over the preview frame.
 */
export function Canvas(props: CanvasProps) {
    const { blocks, selectedId, editing, design } = props;
    const [doc, setDoc] = useState<Document | null>(null);
    const [hoveredId, setHoveredId] = useState<string | null>(null);
    const [dropTarget, setDropTarget] = useState<DropTarget | null>(null);
    const [rects, setRects] = useState<{ selected: Box | null; hovered: Box | null }>({
        selected: null,
        hovered: null,
    });
    const [layoutTick, setLayoutTick] = useState(0);
    const [richEditor, setRichEditor] = useState<Editor | null>(null);
    const latest = useRef(props);
    latest.current = props;
    const { owners } = useExpandedBlocks(blocks);
    const ownersRef = useRef(owners);
    ownersRef.current = owners;

    useLayoutEffect(() => {
        setRects({
            selected: rectOf(doc, selectedId),
            hovered: hoveredId === selectedId ? null : rectOf(doc, hoveredId),
        });
    }, [doc, selectedId, hoveredId, blocks, layoutTick, props.width]);

    useEffect(() => {
        if (!doc) return;

        const relayout = new ResizeObserver(() => setLayoutTick((tick) => tick + 1));
        relayout.observe(doc.body);

        // What a pattern shows is picked as one block, its instance...
        const blockAt = (target: EventTarget | null) => {
            const id = (target as Element | null)?.closest?.('[data-block]')?.getAttribute('data-block') ?? null;

            return id ? (ownersRef.current[id] ?? id) : null;
        };

        const over = (event: MouseEvent) => setHoveredId(blockAt(event.target));
        const leave = () => setHoveredId(null);
        const click = (event: MouseEvent) => {
            const { selectedId: selected, editing: current, onSelect, onEdit } = latest.current;
            const id = blockAt(event.target);
            if (current && id === current.id) return;

            if (id && id === selected && inlineProp(latest.current.blocks, id)) {
                onEdit({ id, point: { x: event.clientX, y: event.clientY } });
            } else {
                onEdit(null);
                onSelect(id);
            }
        };
        const doubleClick = (event: MouseEvent) => {
            const id = blockAt(event.target);
            if (id && inlineProp(latest.current.blocks, id) && latest.current.editing?.id !== id) {
                latest.current.onSelect(id);
                latest.current.onEdit({ id, point: { x: event.clientX, y: event.clientY } });
            }
        };

        const dragOver = (event: DragEvent) => {
            const payload = drag.current;
            if (!payload || !latest.current.design) return;
            const target = findDropTarget(doc, latest.current.blocks, payload, event.clientX, event.clientY);
            setDropTarget(target);
            if (target) {
                event.preventDefault();
                if (event.dataTransfer) event.dataTransfer.dropEffect = payload.kind === 'new' ? 'copy' : 'move';
            }
        };
        const dragLeave = (event: DragEvent) => {
            if (!event.relatedTarget) setDropTarget(null);
        };
        const drop = (event: DragEvent) => {
            const payload = drag.current;
            const target = payload && findDropTarget(doc, latest.current.blocks, payload, event.clientX, event.clientY);
            event.preventDefault();
            setDropTarget(null);
            drag.end();
            if (payload && target) latest.current.onDrop(payload, target);
        };
        const keydown = (event: KeyboardEvent) => latest.current.onFrameKeyDown(event);

        doc.addEventListener('mouseover', over);
        doc.documentElement.addEventListener('mouseleave', leave);
        doc.addEventListener('click', click);
        doc.addEventListener('dblclick', doubleClick);
        doc.addEventListener('dragover', dragOver);
        doc.addEventListener('dragleave', dragLeave);
        doc.addEventListener('drop', drop);
        doc.addEventListener('keydown', keydown);

        return () => {
            relayout.disconnect();
            doc.removeEventListener('mouseover', over);
            doc.documentElement.removeEventListener('mouseleave', leave);
            doc.removeEventListener('click', click);
            doc.removeEventListener('dblclick', doubleClick);
            doc.removeEventListener('dragover', dragOver);
            doc.removeEventListener('dragleave', dragLeave);
            doc.removeEventListener('drop', drop);
            doc.removeEventListener('keydown', keydown);
        };
    }, [doc]);

    useEffect(() => {
        const clear = () => setDropTarget(null);
        window.addEventListener('dragend', clear);
        window.addEventListener('drop', clear);
        return () => {
            window.removeEventListener('dragend', clear);
            window.removeEventListener('drop', clear);
        };
    }, []);

    // Bring blocks picked in the outline into view.
    useEffect(() => {
        if (doc && selectedId && !editing) {
            doc.querySelector(`[data-block="${selectedId}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }
    }, [doc, selectedId, editing]);

    const override = useCallback(
        (block: PreparedBlock) => {
            if (!doc || !editing || block.id !== editing.id || block.problem) return undefined;
            const inline = block.definition?.inline;
            if (!inline) return undefined;
            const value = (block.props as Record<string, unknown>)[inline.prop];

            return inline.rich ? (
                <InlineRichText
                    block={block}
                    value={value as RichTextDoc}
                    point={editing.point}
                    onChange={(next) => latest.current.onInlineChange(block.id, inline.prop, next)}
                    onDone={() => latest.current.onEdit(null)}
                    onEditor={setRichEditor}
                />
            ) : (
                <InlineText
                    doc={doc}
                    block={block}
                    point={editing.point}
                    onChange={(next) => latest.current.onInlineChange(block.id, inline.prop, next)}
                    onDone={() => latest.current.onEdit(null)}
                />
            );
        },
        [doc, editing],
    );

    const selected = selectedId ? findBlock(blocks, selectedId) : null;
    const parentId = selectedId ? (findPosition(blocks, selectedId)?.parent?.id ?? null) : null;

    const overlay = (
        <div className="pointer-events-none absolute inset-0 overflow-visible">
            {rects.hovered && hoveredId && !dropTarget && (
                <Outline box={rects.hovered} tone="hover">
                    <span className="absolute -top-5 left-0 rounded-t bg-primary/80 px-1.5 py-0.5 text-[11px] leading-none font-medium text-primary-foreground">
                        {blockName(findBlock(blocks, hoveredId)?.type ?? '')}
                    </span>
                </Outline>
            )}
            {rects.selected && selected && <Outline box={rects.selected} tone="selected" />}
            {rects.selected && selected && (
                // Hidden rather than removed while dragging: the grip in it may be the drag's source.
                <div
                    className={cn('pointer-events-auto absolute z-10', dropTarget && 'invisible')}
                    style={{
                        left: Math.max(0, rects.selected.left),
                        top: rects.selected.top > 34 ? rects.selected.top - 34 : rects.selected.top + 4,
                    }}
                >
                    {editing?.id === selected.id && richEditor ? (
                        <div className="w-80 overflow-hidden rounded-lg border bg-surface shadow-lg">
                            <RichTextToolbar editor={richEditor} />
                        </div>
                    ) : (
                        <BlockToolbar
                            block={selected}
                            design={design}
                            parentId={parentId}
                            onSelectParent={() => props.onSelect(parentId)}
                            onAdd={() => props.onAdd(selected.id)}
                            onDuplicate={() => props.onDuplicate(selected.id)}
                            onRemove={() => props.onRemove(selected.id)}
                        />
                    )}
                </div>
            )}
            {dropTarget && (
                <div
                    className={cn(
                        'absolute',
                        dropTarget.indicator.kind === 'line'
                            ? 'rounded-full bg-primary shadow-[0_0_0_2px_var(--surface)]'
                            : 'rounded-sm border-2 border-dashed border-primary bg-primary/10',
                    )}
                    style={dropTarget.indicator}
                />
            )}
        </div>
    );

    return (
        <>
            <BlockPreview
                blocks={blocks}
                width={props.width}
                override={override}
                onFrame={setDoc}
                frameCss={frameCss}
                overlay={overlay}
                scope={props.scope}
                theme={props.theme}
            />
            {props.after}
        </>
    );
}

function inlineProp(blocks: BlockNode[], id: string) {
    const block = findBlock(blocks, id);
    const inline = block ? findDefinition(block.type)?.inline : undefined;
    // A bound prop shows record values, and a parameter's value belongs to each use of the pattern, so
    // there's nothing on the canvas to type into...
    const value = (block?.props as Record<string, unknown> | undefined)?.[inline?.prop ?? ''];

    return isBound(value) || isParam(value) ? undefined : inline;
}

function Outline({ box, tone, children }: { box: Box; tone: 'hover' | 'selected'; children?: ReactNode }) {
    return (
        <div
            className={cn(
                'absolute rounded-[2px]',
                tone === 'selected' ? 'outline-2 outline-primary' : 'outline-1 outline-primary/70 outline-dashed',
            )}
            style={box}
        >
            {children}
        </div>
    );
}

type BlockToolbarProps = {
    block: BlockNode;
    design: boolean;
    parentId: string | null;
    onSelectParent: () => void;
    onAdd: () => void;
    onDuplicate: () => void;
    onRemove: () => void;
};

function BlockToolbar({ block, design, parentId, onSelectParent, onAdd, onDuplicate, onRemove }: BlockToolbarProps) {
    const Icon = blockIcon(block.type);

    return (
        <div className="flex h-7 items-center overflow-hidden rounded-md bg-primary text-primary-foreground shadow-md">
            {design && (
                <span
                    draggable
                    onDragStart={(event) => drag.start(event, { kind: 'move', id: block.id })}
                    onDragEnd={() => drag.end()}
                    className="flex h-full cursor-grab items-center pl-1.5 active:cursor-grabbing"
                    aria-label="Drag to move"
                    title="Drag to move"
                >
                    <GripVertical className="size-3.5 opacity-80" />
                </span>
            )}
            <span className="flex items-center gap-1 px-1.5 text-xs font-medium">
                <Icon className="size-3.5" />
                {blockName(block.type)}
            </span>
            <span className="h-full w-px bg-primary-foreground/20" />
            {parentId && (
                <ToolbarButton label="Select the block around it" icon={<ArrowUpLeft />} onClick={onSelectParent} />
            )}
            {design && (
                <>
                    <ToolbarButton label="Add a block" icon={<Plus />} onClick={onAdd} />
                    <ToolbarButton label="Duplicate" icon={<Copy />} onClick={onDuplicate} />
                    <ToolbarButton label="Remove" icon={<Trash2 />} onClick={onRemove} />
                </>
            )}
        </div>
    );
}

function ToolbarButton({ label, icon, onClick }: { label: string; icon: ReactNode; onClick: () => void }) {
    return (
        <Tooltip label={label} side="top">
            <button
                type="button"
                aria-label={label}
                onClick={onClick}
                className="inline-flex h-full w-7 cursor-pointer items-center justify-center hover:bg-primary-hover [&_svg]:size-3.5"
            >
                {icon}
            </button>
        </Tooltip>
    );
}
