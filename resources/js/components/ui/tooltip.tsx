import { Tooltip as TooltipPrimitive } from 'radix-ui';
import type { ReactNode } from 'react';

/** A short label for an icon-only control. Keep the control's own `aria-label` too. */
export function Tooltip({
    label,
    side = 'bottom',
    children,
}: {
    label: ReactNode;
    side?: 'top' | 'bottom' | 'left' | 'right';
    children: ReactNode;
}) {
    return (
        <TooltipPrimitive.Root delayDuration={300}>
            <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
            <TooltipPrimitive.Portal>
                <TooltipPrimitive.Content
                    side={side}
                    sideOffset={6}
                    className="z-50 animate-fade-in rounded-md bg-foreground px-2 py-1 text-xs font-medium text-background shadow-md"
                >
                    {label}
                </TooltipPrimitive.Content>
            </TooltipPrimitive.Portal>
        </TooltipPrimitive.Root>
    );
}

export const TooltipProvider = TooltipPrimitive.Provider;
