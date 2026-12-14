import { ChevronsUpDown, Search } from 'lucide-react';
import { type KeyboardEvent, type ReactNode, useId, useMemo, useState } from 'react';

import { controlClasses, Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

type VisualPickerProps = {
    control: { id: string; 'aria-invalid': boolean; 'aria-describedby'?: string };
    value: string;
    /** Every choice, in the order to list them. */
    options: readonly string[];
    /** Shown before anything is typed, when there are too many options to list them all. */
    featured?: readonly string[];
    label: (option: string) => string;
    preview: (option: string) => ReactNode;
    onChange: (option: string) => void;
    /** Tiles per row: more for small glyphs, fewer for previews that need a caption. */
    columns: 4 | 8;
    searchLabel: string;
    /** The most matches shown at once, so searching thousands of options stays quick. */
    limit?: number;
};

const words = (text: string) => text.toLowerCase().replace(/[-_]/g, ' ');

/** A searchable grid of visual choices, such as icons or shapes, opened from a field-sized trigger. */
export function VisualPicker({
    control,
    value,
    options,
    featured,
    label,
    preview,
    onChange,
    columns,
    searchLabel,
    limit = 96,
}: VisualPickerProps) {
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [active, setActive] = useState(0);
    const listId = useId();

    const matches = useMemo(() => {
        const terms = words(query).split(/\s+/).filter(Boolean);
        if (terms.length === 0) {
            return featured ?? options;
        }

        return options.filter((option) => {
            const text = words(`${option} ${label(option)}`);
            return terms.every((term) => text.includes(term));
        });
    }, [query, options, featured, label]);
    const shown = matches.slice(0, limit);

    const pick = (option: string) => {
        onChange(option);
        setOpen(false);
    };

    const navigate = (event: KeyboardEvent) => {
        const moves: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: columns, ArrowUp: -columns };
        const move = moves[event.key];

        if (move !== undefined && shown.length > 0) {
            event.preventDefault();
            setActive((current) => Math.min(shown.length - 1, Math.max(0, current + move)));
        } else if (event.key === 'Enter' && shown[active]) {
            event.preventDefault();
            pick(shown[active]);
        }
    };

    return (
        <Popover
            open={open}
            onOpenChange={(next) => {
                setOpen(next);
                setQuery('');
                setActive(Math.max(0, (featured ?? options).indexOf(value)));
            }}
        >
            <PopoverTrigger
                {...control}
                className={cn(
                    controlClasses,
                    'flex h-9 cursor-pointer items-center gap-2.5 pl-1.5 text-left hover:bg-muted/50',
                )}
            >
                <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-muted text-foreground">
                    {value && preview(value)}
                </span>
                <span className={cn('flex-1 truncate', !value && 'text-muted-foreground')}>
                    {value ? label(value) : 'Choose…'}
                </span>
                <ChevronsUpDown className="size-3.5 shrink-0 text-muted-foreground" />
            </PopoverTrigger>
            <PopoverContent align="start" className="w-(--radix-popover-trigger-width) min-w-72 p-0">
                <div className="relative border-b p-2">
                    <Search className="pointer-events-none absolute top-1/2 left-4.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input
                        autoFocus
                        role="combobox"
                        aria-label={searchLabel}
                        aria-expanded
                        aria-controls={listId}
                        aria-activedescendant={shown[active] ? `${listId}-${shown[active]}` : undefined}
                        placeholder={searchLabel}
                        value={query}
                        onChange={(event) => {
                            setQuery(event.target.value);
                            setActive(0);
                        }}
                        onKeyDown={navigate}
                        className="h-8 pl-7 text-[13px]"
                    />
                </div>
                <div className="max-h-72 overflow-y-auto p-2">
                    {shown.length === 0 ? (
                        <p className="px-2 py-6 text-center text-[13px] text-muted-foreground">
                            Nothing matches “{query}”.
                        </p>
                    ) : (
                        <div
                            id={listId}
                            role="listbox"
                            aria-label={searchLabel}
                            className={cn('grid gap-1', columns === 8 ? 'grid-cols-8' : 'grid-cols-4')}
                        >
                            {shown.map((option, index) => (
                                <button
                                    key={option}
                                    ref={
                                        index === active
                                            ? (node) => node?.scrollIntoView({ block: 'nearest' })
                                            : undefined
                                    }
                                    id={`${listId}-${option}`}
                                    type="button"
                                    role="option"
                                    tabIndex={-1}
                                    aria-selected={option === value}
                                    title={label(option)}
                                    onClick={() => pick(option)}
                                    onMouseEnter={() => setActive(index)}
                                    className={cn(
                                        'flex cursor-pointer flex-col items-center justify-center gap-1 rounded-md text-muted-foreground transition-colors',
                                        columns === 8 ? 'aspect-square' : 'px-1 pt-2 pb-1.5',
                                        index === active && 'bg-muted text-foreground',
                                        option === value && 'bg-primary/10 text-primary ring-1 ring-primary/40',
                                    )}
                                >
                                    {preview(option)}
                                    {columns === 4 && <span className="text-[11px] leading-none">{label(option)}</span>}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
                {matches.length > 0 && (
                    <p className="border-t px-3 py-1.5 text-[11px] text-muted-foreground">
                        {query === '' && featured
                            ? `Popular picks · search ${options.length.toLocaleString()} in all`
                            : matches.length > shown.length
                              ? `Showing ${shown.length} of ${matches.length.toLocaleString()} · keep typing to narrow`
                              : `${matches.length} ${matches.length === 1 ? 'match' : 'matches'}`}
                    </p>
                )}
            </PopoverContent>
        </Popover>
    );
}
