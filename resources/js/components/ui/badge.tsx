import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

const tones = {
    neutral: 'bg-muted text-muted-foreground ring-border',
    primary: 'bg-accent text-accent-foreground ring-primary/20',
    success: 'bg-success/10 text-success ring-success/25',
    warning: 'bg-warning/15 text-foreground ring-warning/30',
    destructive: 'bg-destructive/10 text-destructive ring-destructive/25',
};

export function Badge({
    tone = 'neutral',
    className,
    ...props
}: ComponentProps<'span'> & { tone?: keyof typeof tones }) {
    return (
        <span
            className={cn(
                'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset',
                tones[tone],
                className,
            )}
            {...props}
        />
    );
}
