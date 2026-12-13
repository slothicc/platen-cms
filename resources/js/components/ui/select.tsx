import { ChevronDown } from 'lucide-react';
import type { ComponentProps } from 'react';

import { controlClasses } from '@/components/ui/input';
import { cn } from '@/lib/utils';

/** A native select styled like the other controls, so it stays keyboard and screen-reader friendly. */
export function Select({ className, children, ...props }: ComponentProps<'select'>) {
    return (
        <div className={cn('relative', className)}>
            <select className={cn(controlClasses, 'h-9 cursor-pointer appearance-none pr-8')} {...props}>
                {children}
            </select>
            <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        </div>
    );
}
