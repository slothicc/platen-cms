import { DropdownMenu as Menu } from 'radix-ui';
import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

export const DropdownMenu = Menu.Root;
export const DropdownMenuTrigger = Menu.Trigger;
export const DropdownMenuRadioGroup = Menu.RadioGroup;

export function DropdownMenuContent({ className, sideOffset = 6, ...props }: ComponentProps<typeof Menu.Content>) {
    return (
        <Menu.Portal>
            <Menu.Content
                sideOffset={sideOffset}
                className={cn(
                    'z-50 min-w-52 animate-fade-in overflow-hidden rounded-xl border bg-surface p-1 text-surface-foreground shadow-lg shadow-black/5',
                    className,
                )}
                {...props}
            />
        </Menu.Portal>
    );
}

const itemClasses =
    'relative flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm outline-none select-none data-highlighted:bg-muted data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:size-4 [&_svg]:text-muted-foreground';

export function DropdownMenuItem({
    className,
    destructive = false,
    ...props
}: ComponentProps<typeof Menu.Item> & { destructive?: boolean }) {
    return (
        <Menu.Item
            className={cn(
                itemClasses,
                destructive && 'text-destructive data-highlighted:bg-destructive/10 [&_svg]:text-destructive',
                className,
            )}
            {...props}
        />
    );
}

export function DropdownMenuRadioItem({ className, children, ...props }: ComponentProps<typeof Menu.RadioItem>) {
    return (
        <Menu.RadioItem className={cn(itemClasses, 'pr-8', className)} {...props}>
            {children}
            <Menu.ItemIndicator className="absolute right-2.5 size-1.5 rounded-full bg-primary" />
        </Menu.RadioItem>
    );
}

export function DropdownMenuLabel({ className, ...props }: ComponentProps<typeof Menu.Label>) {
    return (
        <Menu.Label className={cn('px-2.5 py-1.5 text-xs font-medium text-muted-foreground', className)} {...props} />
    );
}

export function DropdownMenuSeparator({ className, ...props }: ComponentProps<typeof Menu.Separator>) {
    return <Menu.Separator className={cn('-mx-1 my-1 h-px bg-border', className)} {...props} />;
}
