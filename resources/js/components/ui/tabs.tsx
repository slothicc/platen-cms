import { Tabs as TabsPrimitive } from 'radix-ui';
import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

export const Tabs = TabsPrimitive.Root;

export function TabsList({ className, ...props }: ComponentProps<typeof TabsPrimitive.List>) {
    return <TabsPrimitive.List className={cn('flex gap-1 border-b px-3', className)} {...props} />;
}

export function TabsTrigger({ className, ...props }: ComponentProps<typeof TabsPrimitive.Trigger>) {
    return (
        <TabsPrimitive.Trigger
            className={cn(
                '-mb-px inline-flex h-10 cursor-pointer items-center gap-1.5 border-b-2 border-transparent px-2 text-[13px] font-medium text-muted-foreground transition-colors',
                'hover:text-foreground focus-visible:text-foreground focus-visible:outline-none',
                'data-[state=active]:border-primary data-[state=active]:text-foreground [&_svg]:size-3.5',
                className,
            )}
            {...props}
        />
    );
}

export function TabsContent({ className, ...props }: ComponentProps<typeof TabsPrimitive.Content>) {
    return <TabsPrimitive.Content className={cn('focus-visible:outline-none', className)} {...props} />;
}
