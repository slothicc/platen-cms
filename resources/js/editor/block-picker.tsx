import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';

import type { BlockDefinition } from '@/blocks/define';
import { blockDefinitions } from '@/blocks/registry';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

import { blockIcon } from './block-meta';

const categories: Record<string, string> = { layout: 'Layout', element: 'Elements' };

type BlockPickerProps = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** Where the block will go, such as "inside Container". */
    placement: string;
    allowed: (type: string) => boolean;
    onPick: (type: string) => void;
};

export function BlockPicker({ open, onOpenChange, placement, allowed, onPick }: BlockPickerProps) {
    const [query, setQuery] = useState('');

    const groups = useMemo(() => {
        const needle = query.trim().toLowerCase();
        const matches = blockDefinitions
            .filter((definition) => definition.type !== 'pattern')
            .filter(
                (definition) =>
                    allowed(definition.type) &&
                    (!needle ||
                        definition.name.toLowerCase().includes(needle) ||
                        definition.description.toLowerCase().includes(needle)),
            );

        return Object.entries(categories)
            .map(([category, label]) => ({ label, blocks: matches.filter((block) => block.category === category) }))
            .filter((group) => group.blocks.length > 0);
    }, [query, allowed]);

    return (
        <Dialog
            open={open}
            onOpenChange={(next) => {
                onOpenChange(next);
                setQuery('');
            }}
            title="Add a block"
            description={`It will be added ${placement}.`}
            className="max-w-2xl"
        >
            <div className="relative mb-4">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                    autoFocus
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search blocks"
                    aria-label="Search blocks"
                    className="pl-9"
                />
            </div>

            {groups.length === 0 && (
                <p className="py-8 text-center text-sm text-muted-foreground">
                    No blocks fit here that match your search.
                </p>
            )}

            <div className="grid gap-5">
                {groups.map((group) => (
                    <section key={group.label}>
                        <h3 className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                            {group.label}
                        </h3>
                        <div className="grid gap-2 sm:grid-cols-2">
                            {group.blocks.map((definition) => (
                                <BlockOption key={definition.type} definition={definition} onPick={onPick} />
                            ))}
                        </div>
                    </section>
                ))}
            </div>
        </Dialog>
    );
}

function BlockOption({ definition, onPick }: { definition: BlockDefinition; onPick: (type: string) => void }) {
    const Icon = blockIcon(definition.type);

    return (
        <button
            type="button"
            onClick={() => onPick(definition.type)}
            className={cn(
                'flex cursor-pointer items-start gap-3 rounded-lg border bg-surface p-3 text-left transition-colors',
                'hover:border-primary/40 hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
            )}
        >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                <Icon className="size-4" />
            </span>
            <span className="min-w-0">
                <span className="block text-sm font-medium">{definition.name}</span>
                <span className="line-clamp-2 text-[13px] text-muted-foreground">{definition.description}</span>
            </span>
        </button>
    );
}
