import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

export function CodeBlock({ className, ...props }: ComponentProps<'pre'>) {
    return (
        <pre
            className={cn(
                'overflow-auto rounded-lg border bg-muted/50 px-4 py-3 font-mono text-[13px] leading-relaxed text-foreground',
                className,
            )}
            {...props}
        />
    );
}
