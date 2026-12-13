import type { ComponentProps } from 'react';

import { controlClasses } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export function Textarea({ className, rows = 3, ...props }: ComponentProps<'textarea'>) {
    return (
        <textarea
            rows={rows}
            className={cn(controlClasses, 'min-h-16 resize-y py-2 leading-relaxed', className)}
            {...props}
        />
    );
}
