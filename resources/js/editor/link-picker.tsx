import {
    Check,
    ChevronsUpDown,
    FileText,
    Globe,
    Hash,
    Link2,
    type LucideIcon,
    Mail,
    Phone,
    Search,
} from 'lucide-react';
import { createContext, type KeyboardEvent, useContext, useId, useState } from 'react';

import { controlClasses, Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

import { describeLink, type LinkOption, type LinkTargets, linkSuggestions } from './links';

const LinkTargetsContext = createContext<LinkTargets>({ pages: [], anchors: [] });

/** The pages and anchors on the current page that link fields offer. */
export const LinkTargetsProvider = LinkTargetsContext.Provider;

export function useLinkTargets() {
    return useContext(LinkTargetsContext);
}

const kindIcons: Record<LinkOption['kind'], LucideIcon> = {
    page: FileText,
    anchor: Hash,
    web: Globe,
    email: Mail,
    phone: Phone,
};

/** A link field: shows where the link goes, and opens a search of the site's pages and anchors. */
export function LinkField({
    control,
    value,
    onChange,
}: {
    control: { id: string; 'aria-invalid': boolean; 'aria-describedby'?: string };
    value: string;
    onChange: (href: string) => void;
}) {
    const targets = useLinkTargets();
    const [open, setOpen] = useState(false);
    const link = value ? describeLink(value, targets) : null;
    const Icon = link ? kindIcons[link.kind] : Link2;

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger
                {...control}
                className={cn(
                    controlClasses,
                    'flex h-9 cursor-pointer items-center gap-2.5 pl-1.5 text-left hover:bg-muted/50',
                )}
            >
                <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                    <Icon className="size-3.5" />
                </span>
                <span className="flex min-w-0 flex-1 items-baseline gap-2">
                    <span className={cn('truncate', !link && 'text-muted-foreground')}>
                        {link?.title ?? 'Choose a page or paste a link…'}
                    </span>
                    {link?.detail && (
                        <span className="truncate font-mono text-[11px] text-muted-foreground">{link.detail}</span>
                    )}
                </span>
                <ChevronsUpDown className="size-3.5 shrink-0 text-muted-foreground" />
            </PopoverTrigger>
            <PopoverContent align="start" className="w-(--radix-popover-trigger-width) min-w-72 p-0">
                <LinkSearch
                    value={value}
                    onPick={(href) => {
                        onChange(href);
                        setOpen(false);
                    }}
                />
            </PopoverContent>
        </Popover>
    );
}

/**
 * Searches the site's pages and this page's anchors. Anything else that is a usable link (a web address,
 * an email address, a phone number, `/path#anchor`) can be typed and picked too.
 */
export function LinkSearch({
    value,
    onPick,
    onEscape,
}: {
    value: string;
    onPick: (href: string) => void;
    onEscape?: () => void;
}) {
    const targets = useLinkTargets();
    const [query, setQuery] = useState('');
    const [active, setActive] = useState(0);
    const listId = useId();

    const { custom, pages, anchors } = linkSuggestions(query, targets);
    const groups = [
        { label: 'Link to', options: custom ? [custom] : [] },
        { label: 'Pages', options: pages },
        { label: 'Sections on this page', options: anchors },
    ]
        .filter((group) => group.options.length > 0)
        .map((group, index, all) => ({
            ...group,
            start: all.slice(0, index).reduce((count, previous) => count + previous.options.length, 0),
        }));
    const options = groups.flatMap((group) => group.options);
    const optionId = (index: number) => `${listId}-${index}`;

    const navigate = (event: KeyboardEvent) => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            const step = event.key === 'ArrowDown' ? 1 : -1;
            setActive((current) => Math.min(options.length - 1, Math.max(0, current + step)));
        } else if (event.key === 'Enter') {
            event.preventDefault();
            event.stopPropagation();
            const option = options[active];
            if (option) {
                onPick(option.href);
            }
        } else if (event.key === 'Escape' && onEscape) {
            event.preventDefault();
            onEscape();
        }
    };

    return (
        <div>
            <div className="relative border-b p-2">
                <Search className="pointer-events-none absolute top-1/2 left-4.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                    autoFocus
                    role="combobox"
                    aria-label="Search pages or paste a link"
                    aria-expanded
                    aria-controls={listId}
                    aria-activedescendant={options[active] ? optionId(active) : undefined}
                    placeholder="Search pages or paste a link"
                    value={query}
                    onChange={(event) => {
                        setQuery(event.target.value);
                        setActive(0);
                    }}
                    onKeyDown={navigate}
                    className="h-8 pl-7 text-[13px]"
                />
            </div>
            <div id={listId} role="listbox" aria-label="Links" className="max-h-72 overflow-y-auto p-1">
                {options.length === 0 && (
                    <p className="px-3 py-5 text-center text-[13px] text-muted-foreground">
                        {query
                            ? 'No pages match. Links start with https://, /, #, mailto: or tel:.'
                            : 'There are no pages to link to yet. Paste a web address instead.'}
                    </p>
                )}
                {groups.map((group) => (
                    <div key={group.label} role="group" aria-label={group.label} className="py-1">
                        <p className="px-2 pt-1 pb-1.5 text-[11px] font-medium text-muted-foreground">{group.label}</p>
                        {group.options.map((option, offset) => {
                            const position = group.start + offset;
                            const Icon = kindIcons[option.kind];

                            return (
                                <button
                                    key={`${group.label}-${option.href}`}
                                    ref={
                                        position === active
                                            ? (node) => node?.scrollIntoView({ block: 'nearest' })
                                            : undefined
                                    }
                                    id={optionId(position)}
                                    type="button"
                                    role="option"
                                    tabIndex={-1}
                                    aria-selected={option.href === value}
                                    onClick={() => onPick(option.href)}
                                    onMouseEnter={() => setActive(position)}
                                    className={cn(
                                        'flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-[13px]',
                                        position === active && 'bg-muted',
                                    )}
                                >
                                    <Icon className="size-3.5 shrink-0 text-muted-foreground" />
                                    <span className="min-w-0 flex-1 truncate">{option.title}</span>
                                    {option.detail && (
                                        <span className="max-w-[45%] truncate font-mono text-[11px] text-muted-foreground">
                                            {option.detail}
                                        </span>
                                    )}
                                    {option.href === value && <Check className="size-3.5 shrink-0 text-primary" />}
                                </button>
                            );
                        })}
                    </div>
                ))}
            </div>
        </div>
    );
}
