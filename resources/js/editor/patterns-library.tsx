import { Blocks, Search } from 'lucide-react';
import { useMemo, useState } from 'react';

import type { Pattern } from '@/blocks/patterns';
import { usePatterns } from '@/blocks/patterns-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type PatternsLibraryProps = {
    /** `synced` follows the pattern; `blocks` copies it onto the page as blocks to change freely. */
    onAdd: (pattern: Pattern, mode: 'synced' | 'blocks') => void;
};

const uncategorised = 'Other';

/** The site's patterns, grouped by category: add one to the page as an instance, or as plain blocks. */
export function PatternsLibrary({ onAdd }: PatternsLibraryProps) {
    const patterns = usePatterns();
    const [query, setQuery] = useState('');

    const groups = useMemo(() => {
        const needle = query.trim().toLowerCase();
        const matches = patterns.filter(
            (pattern) =>
                !needle ||
                pattern.title.toLowerCase().includes(needle) ||
                (pattern.content.description ?? '').toLowerCase().includes(needle) ||
                (pattern.content.category ?? '').toLowerCase().includes(needle),
        );
        const byCategory = Map.groupBy(matches, (pattern) => pattern.content.category || uncategorised);

        return [...byCategory.entries()].sort(([a], [b]) =>
            a === uncategorised ? 1 : b === uncategorised ? -1 : a.localeCompare(b),
        );
    }, [patterns, query]);

    if (patterns.length === 0) {
        return (
            <div className="p-4 text-[13px] text-muted-foreground">
                <Blocks className="mb-2 size-5" />
                <p>No patterns yet. Build one under Design, then add it to any page from here.</p>
            </div>
        );
    }

    return (
        <div className="grid gap-4 p-3">
            <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search patterns"
                    aria-label="Search patterns"
                    className="h-8 pl-8 text-[13px]"
                />
            </div>

            {groups.map(([category, members]) => (
                <section key={category}>
                    <h3 className="mb-2 px-0.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                        {category}
                    </h3>
                    <ul className="grid gap-1.5">
                        {members.map((pattern) => (
                            <li key={pattern.id} className="rounded-lg border bg-surface p-2.5">
                                <p className="text-sm font-medium">{pattern.title}</p>
                                {pattern.content.description && (
                                    <p className="mt-0.5 line-clamp-2 text-[13px] text-muted-foreground">
                                        {pattern.content.description}
                                    </p>
                                )}
                                <div className="mt-2 flex gap-1.5">
                                    <Button size="sm" variant="outline" onClick={() => onAdd(pattern, 'synced')}>
                                        Add
                                    </Button>
                                    <Button size="sm" variant="ghost" onClick={() => onAdd(pattern, 'blocks')}>
                                        Add as blocks
                                    </Button>
                                </div>
                            </li>
                        ))}
                    </ul>
                </section>
            ))}

            {groups.length === 0 && (
                <p className="py-6 text-center text-[13px] text-muted-foreground">No patterns match.</p>
            )}

            <p className="px-0.5 text-xs text-muted-foreground">
                “Add” follows the pattern, so edits to it reach this page. “Add as blocks” copies it here to change
                freely.
            </p>
        </div>
    );
}
