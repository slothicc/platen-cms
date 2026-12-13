import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

export const controlClasses = cn(
    'w-full rounded-lg border border-input bg-surface px-3 text-sm text-foreground shadow-xs transition-colors',
    'placeholder:text-muted-foreground/70 read-only:bg-muted read-only:text-muted-foreground',
    'focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/20 focus-visible:outline-none',
    'disabled:cursor-not-allowed disabled:opacity-60',
    'aria-invalid:border-destructive aria-invalid:focus-visible:ring-destructive/20',
);

export function Input({ className, ...props }: ComponentProps<'input'>) {
    return <input className={cn(controlClasses, 'h-9', className)} {...props} />;
}
