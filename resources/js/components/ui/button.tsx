import { Slot } from 'radix-ui';
import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

const variants = {
    primary: 'bg-primary text-primary-foreground shadow-xs hover:bg-primary-hover',
    secondary: 'bg-muted text-foreground hover:bg-border/70',
    outline: 'border border-input bg-surface text-foreground shadow-xs hover:bg-muted',
    ghost: 'text-muted-foreground hover:bg-muted hover:text-foreground',
    destructive: 'bg-destructive text-destructive-foreground shadow-xs hover:bg-destructive-hover',
    link: 'px-0! text-primary underline-offset-4 hover:underline',
};

const sizes = {
    sm: 'h-8 gap-1.5 rounded-md px-3 text-[13px]',
    md: 'h-9 gap-2 rounded-lg px-3.5 text-sm',
    lg: 'h-10 gap-2 rounded-lg px-4 text-sm',
    icon: 'size-9 rounded-lg',
};

export type ButtonProps = ComponentProps<'button'> & {
    variant?: keyof typeof variants;
    size?: keyof typeof sizes;
    asChild?: boolean;
};

export function buttonClasses({
    variant = 'primary',
    size = 'md',
    className,
}: Pick<ButtonProps, 'variant' | 'size' | 'className'>) {
    return cn(
        'inline-flex shrink-0 cursor-pointer items-center justify-center font-medium whitespace-nowrap transition-colors select-none',
        'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none',
        'disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0',
        variants[variant],
        sizes[size],
        className,
    );
}

export function Button({ variant, size, asChild = false, className, type, ...props }: ButtonProps) {
    const Component = asChild ? Slot.Root : 'button';

    return (
        <Component
            type={asChild ? undefined : (type ?? 'button')}
            className={buttonClasses({ variant, size, className })}
            {...props}
        />
    );
}
