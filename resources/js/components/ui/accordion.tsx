import { ChevronDown } from 'lucide-react';
import { Accordion as AccordionPrimitive } from 'radix-ui';
import type { ComponentProps, ReactNode } from 'react';

import { cn } from '@/lib/utils';

export const Accordion = AccordionPrimitive.Root;

/** A collapsible group of settings, such as "Typography" in the style panel. */
export function AccordionItem({
    value,
    title,
    aside,
    className,
    children,
}: {
    value: string;
    title: ReactNode;
    /** Shown before the chevron, such as a count of values set. */
    aside?: ReactNode;
    className?: string;
    children: ReactNode;
}) {
    return (
        <AccordionPrimitive.Item value={value} className={cn('border-b', className)}>
            <AccordionPrimitive.Header>
                <AccordionPrimitive.Trigger className="group flex h-11 w-full cursor-pointer items-center gap-2 px-4 text-left text-[13px] font-semibold transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none">
                    <span className="flex-1">{title}</span>
                    {aside}
                    <ChevronDown className="size-4 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" />
                </AccordionPrimitive.Trigger>
            </AccordionPrimitive.Header>
            <AccordionContent>{children}</AccordionContent>
        </AccordionPrimitive.Item>
    );
}

function AccordionContent({ className, ...props }: ComponentProps<typeof AccordionPrimitive.Content>) {
    return <AccordionPrimitive.Content className={cn('grid gap-4 px-4 pt-1 pb-5', className)} {...props} />;
}
