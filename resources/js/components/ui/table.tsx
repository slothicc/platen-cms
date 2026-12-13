import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

export function Table({ className, ...props }: ComponentProps<'table'>) {
    return (
        <div className="relative overflow-x-auto">
            <table className={cn('w-full text-left text-sm', className)} {...props} />
        </div>
    );
}

export function TableHead({ className, ...props }: ComponentProps<'th'>) {
    return (
        <th
            className={cn(
                'border-b bg-muted/40 px-4 py-2.5 text-xs font-medium tracking-wide text-muted-foreground uppercase first:pl-6 last:pr-6',
                className,
            )}
            {...props}
        />
    );
}

export function TableRow({ className, ...props }: ComponentProps<'tr'>) {
    return <tr className={cn('border-b transition-colors last:border-b-0 hover:bg-muted/40', className)} {...props} />;
}

export function TableCell({ className, ...props }: ComponentProps<'td'>) {
    return <td className={cn('px-4 py-3 align-middle whitespace-nowrap first:pl-6 last:pr-6', className)} {...props} />;
}
