import { Link } from '@inertiajs/react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

import { cn } from '@/lib/utils';

export type PaginationLink = { url: string | null; label: string; active: boolean };

const item =
    'inline-flex h-8 min-w-8 items-center justify-center gap-1 rounded-md px-2 text-[13px] font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none';

/** Page links from a server paginator's `links`: previous, numbered pages with gaps, next. */
export function Pagination({ links, className }: { links: PaginationLink[]; className?: string }) {
    if (links.length <= 3) {
        return null;
    }

    const last = links.length - 1;

    return (
        <nav aria-label="Pages" className={cn('flex flex-wrap items-center justify-center gap-1', className)}>
            {links.map((link, index) => {
                const label =
                    index === 0 ? (
                        <>
                            <ChevronLeft className="size-4" />
                            <span className="hidden sm:inline">Previous</span>
                        </>
                    ) : index === last ? (
                        <>
                            <span className="hidden sm:inline">Next</span>
                            <ChevronRight className="size-4" />
                        </>
                    ) : (
                        link.label
                    );

                if (!link.url) {
                    return (
                        <span
                            key={`${index}-${link.label}`}
                            className={cn(item, 'text-muted-foreground/60')}
                            aria-hidden={index !== 0 && index !== last}
                        >
                            {label}
                        </span>
                    );
                }

                return (
                    <Link
                        key={`${index}-${link.label}`}
                        href={link.url}
                        preserveScroll
                        preserveState
                        aria-current={link.active ? 'page' : undefined}
                        aria-label={index === 0 ? 'Previous page' : index === last ? 'Next page' : `Page ${link.label}`}
                        className={cn(
                            item,
                            link.active
                                ? 'bg-accent text-accent-foreground'
                                : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                        )}
                    >
                        {label}
                    </Link>
                );
            })}
        </nav>
    );
}
