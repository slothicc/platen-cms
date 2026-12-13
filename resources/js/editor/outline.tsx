import { ChevronRight, Copy, GripVertical, MoreHorizontal, Plus, Trash2 } from 'lucide-react';
import { type DragEvent, useState } from 'react';

import type { BlockNode } from '@/blocks/document';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

import { blockIcon, blockName, blockSummary } from './block-meta';
import { canContain, findBlock } from './tree';

export type DropTarget = { parentId: string | null; index: number };
type Hint = { id: string; place: 'before' | 'after' | 'inside' };

type OutlineProps = {
    blocks: BlockNode[];
    selectedId: string | null;
    errorIds: Set<string>;
    /** Content mode: blocks can be selected but not moved, added or removed. */
    locked: boolean;
    onSelect: (id: string) => void;
    onMove: (id: string, target: DropTarget) => void;
    onDuplicate: (id: string) => void;
    onRemove: (id: string) => void;
    onAdd: () => void;
};

/** The page's blocks as a tree. Designers drag rows to reorder and nest them. */
export function Outline(props: OutlineProps) {
    const { blocks, locked, onAdd } = props;
    const [dragging, setDragging] = useState<string | null>(null);
    const [hint, setHint] = useState<Hint | null>(null);

    const dropAt = (target: DropTarget | null) => {
        if (dragging && target) {
            props.onMove(dragging, target);
        }
        setDragging(null);
        setHint(null);
    };

    return (
        <div className="flex h-full flex-col">
            <div className="flex h-11 shrink-0 items-center justify-between border-b px-3">
                <h2 className="text-[13px] font-semibold">Outline</h2>
                {!locked && (
                    <Button size="sm" variant="ghost" onClick={onAdd} className="-mr-1.5 h-7 px-2">
                        <Plus />
                        Add block
                    </Button>
                )}
            </div>
            <div
                role="tree"
                aria-label="Page blocks"
                className="min-h-0 flex-1 overflow-y-auto p-2"
                onDragOver={(event) => dragging && event.target === event.currentTarget && event.preventDefault()}
                onDrop={(event) =>
                    event.target === event.currentTarget && dropAt({ parentId: null, index: blocks.length })
                }
            >
                {blocks.length === 0 ? (
                    <p className="px-2 py-6 text-center text-[13px] text-muted-foreground">
                        This page is empty. {!locked && 'Add a block to start.'}
                    </p>
                ) : (
                    <Rows
                        {...props}
                        list={blocks}
                        parent={null}
                        depth={0}
                        dragging={dragging}
                        hint={hint}
                        setDragging={setDragging}
                        setHint={setHint}
                        dropAt={dropAt}
                    />
                )}
            </div>
        </div>
    );
}

type RowsProps = OutlineProps & {
    list: BlockNode[];
    parent: BlockNode | null;
    depth: number;
    dragging: string | null;
    hint: Hint | null;
    setDragging: (id: string | null) => void;
    setHint: (hint: Hint | null) => void;
    dropAt: (target: DropTarget | null) => void;
};

function Rows(props: RowsProps) {
    return props.list.map((block, index) => <Row key={block.id} {...props} block={block} index={index} />);
}

function Row(props: RowsProps & { block: BlockNode; index: number }) {
    const { block, index, parent, depth, selectedId, locked, dragging, hint, blocks } = props;
    const [open, setOpen] = useState(true);
    const children = block.children ?? [];
    const Icon = blockIcon(block.type);
    const summary = blockSummary(block);
    const selected = block.id === selectedId;

    const placeFor = (event: DragEvent<HTMLElement>): Hint['place'] | null => {
        const moving = dragging ? findBlock(blocks, dragging) : null;
        if (!moving || moving.id === block.id) {
            return null;
        }

        const { top, height } = event.currentTarget.getBoundingClientRect();
        const ratio = (event.clientY - top) / height;
        const accepts = canContain(block.type, moving.type);
        const fitsBeside = canContain(parent?.type ?? null, moving.type);

        if (accepts && ratio > 0.3 && ratio < 0.7) {
            return 'inside';
        }
        if (fitsBeside) {
            return ratio < 0.5 ? 'before' : 'after';
        }

        return accepts ? 'inside' : null;
    };

    const target = (place: Hint['place']): DropTarget =>
        place === 'inside'
            ? { parentId: block.id, index: children.length }
            : { parentId: parent?.id ?? null, index: place === 'before' ? index : index + 1 };

    const rowHint = hint?.id === block.id ? hint.place : null;

    return (
        <div role="treeitem" aria-selected={selected} aria-expanded={children.length > 0 ? open : undefined}>
            <div
                draggable={!locked}
                onDragStart={(event) => {
                    event.stopPropagation();
                    event.dataTransfer.effectAllowed = 'move';
                    event.dataTransfer.setData('text/plain', block.id);
                    props.setDragging(block.id);
                }}
                onDragEnd={() => props.dropAt(null)}
                onDragOver={(event) => {
                    const place = placeFor(event);
                    if (place) {
                        event.preventDefault();
                        event.stopPropagation();
                        if (rowHint !== place) {
                            props.setHint({ id: block.id, place });
                        }
                    }
                }}
                onDrop={(event) => {
                    const place = placeFor(event);
                    event.preventDefault();
                    event.stopPropagation();
                    props.dropAt(place ? target(place) : null);
                }}
                onClick={() => props.onSelect(block.id)}
                className={cn(
                    'group relative flex h-8 cursor-pointer items-center gap-1.5 rounded-md pr-1 text-[13px] transition-colors',
                    selected ? 'bg-accent text-accent-foreground' : 'text-foreground hover:bg-muted',
                    dragging === block.id && 'opacity-40',
                    rowHint === 'inside' && 'ring-2 ring-primary ring-inset',
                )}
                style={{ paddingLeft: depth * 14 + 4 }}
            >
                {rowHint === 'before' && <DropLine className="top-0" indent={depth * 14} />}
                {rowHint === 'after' && <DropLine className="bottom-0" indent={depth * 14} />}

                {children.length > 0 ? (
                    <button
                        type="button"
                        aria-label={open ? 'Collapse' : 'Expand'}
                        onClick={(event) => {
                            event.stopPropagation();
                            setOpen(!open);
                        }}
                        className="inline-flex size-4 cursor-pointer items-center justify-center rounded text-muted-foreground hover:text-foreground"
                    >
                        <ChevronRight className={cn('size-3.5 transition-transform', open && 'rotate-90')} />
                    </button>
                ) : (
                    <span className="size-4" />
                )}
                <Icon className={cn('size-3.5 shrink-0', !selected && 'text-muted-foreground')} />
                <span className="shrink-0 font-medium">{blockName(block.type)}</span>
                {summary && <span className="min-w-0 truncate text-muted-foreground">{summary}</span>}
                {props.errorIds.has(block.id) && (
                    <span className="size-1.5 shrink-0 rounded-full bg-destructive" aria-label="Has problems" />
                )}

                {!locked && (
                    <span className="ml-auto flex shrink-0 items-center opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 data-[open=true]:opacity-100">
                        <GripVertical className="size-3.5 cursor-grab text-muted-foreground" aria-hidden />
                        <RowMenu
                            onDuplicate={() => props.onDuplicate(block.id)}
                            onRemove={() => props.onRemove(block.id)}
                        />
                    </span>
                )}
            </div>
            {open && children.length > 0 && (
                <div role="group">
                    <Rows {...props} list={children} parent={block} depth={depth + 1} />
                </div>
            )}
        </div>
    );
}

function DropLine({ className, indent }: { className: string; indent: number }) {
    return (
        <span
            className={cn(
                'pointer-events-none absolute right-0 h-0.5 -translate-y-px rounded-full bg-primary',
                className,
            )}
            style={{ left: indent + 4 }}
        />
    );
}

function RowMenu({ onDuplicate, onRemove }: { onDuplicate: () => void; onRemove: () => void }) {
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <button
                    type="button"
                    aria-label="Block actions"
                    onClick={(event) => event.stopPropagation()}
                    className="inline-flex size-6 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-border/60 hover:text-foreground"
                >
                    <MoreHorizontal className="size-3.5" />
                </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" onClick={(event) => event.stopPropagation()}>
                <DropdownMenuItem onSelect={onDuplicate}>
                    <Copy />
                    Duplicate
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={onRemove} destructive>
                    <Trash2 />
                    Remove
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
