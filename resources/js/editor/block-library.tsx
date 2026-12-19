import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';

import { blockDefinitions } from '@/blocks/registry';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

import { blockIcon } from './block-meta';
import { drag } from './drag';

const categories: Record<string, string> = { layout: 'Layout', element: 'Elements' };

/** Every block as a tile: drag one onto the canvas, or click it to add it at the current insertion point. */
export function BlockLibrary({ onAdd }: { onAdd: (type: string) => void }) {
    const [query, setQuery] = useState('');

    const groups = useMemo(() => {
        const needle = query.trim().toLowerCase();
        // Patterns have their own panel, which knows which patterns there are...
        const matches = blockDefinitions
            .filter((definition) => definition.type !== 'pattern')
            .filter(
                (definition) =>
                    !needle ||
                    definition.name.toLowerCase().includes(needle) ||
                    definition.description.toLowerCase().includes(needle),
            );

        return Object.entries(categories)
            .map(([category, label]) => ({ label, blocks: matches.filter((block) => block.category === category) }))
            .filter((group) => group.blocks.length > 0);
    }, [query]);

    return (
        <div className="grid gap-4 p-3">
            <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search blocks"
                    aria-label="Search blocks"
                    className="h-8 pl-8 text-[13px]"
                />
            </div>

            {groups.map((group) => (
                <section key={group.label}>
                    <h3 className="mb-2 px-0.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                        {group.label}
                    </h3>
                    <div className="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-1.5">
                        {group.blocks.map((definition) => {
                            const Icon = blockIcon(definition.type);
                            return (
                                <button
                                    key={definition.type}
                                    type="button"
                                    draggable
                                    onDragStart={(event) => drag.start(event, { kind: 'new', type: definition.type })}
                                    onDragEnd={() => drag.end()}
                                    onClick={() => onAdd(definition.type)}
                                    title={definition.description}
                                    className={cn(
                                        'flex aspect-[5/4] cursor-grab flex-col items-center justify-center gap-1.5 rounded-lg border bg-surface px-1 text-center text-xs font-medium text-foreground transition-colors',
                                        'hover:border-primary/40 hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none active:cursor-grabbing',
                                    )}
                                >
                                    <Icon className="size-5 text-muted-foreground" />
                                    {definition.name}
                                </button>
                            );
                        })}
                    </div>
                </section>
            ))}

            {groups.length === 0 && (
                <p className="py-6 text-center text-[13px] text-muted-foreground">No blocks match.</p>
            )}

            <p className="px-0.5 text-xs text-muted-foreground">
                Drag a block onto the page, or click to add it after the selected block.
            </p>
        </div>
    );
}
