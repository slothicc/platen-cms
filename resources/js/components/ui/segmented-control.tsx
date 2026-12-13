import type { LucideIcon } from 'lucide-react';
import { ToggleGroup } from 'radix-ui';

import { cn } from '@/lib/utils';

type Option<Value extends string> = { value: Value; label: string; icon?: LucideIcon };

/** A compact single choice between a few options, such as preview widths. */
export function SegmentedControl<Value extends string>({
    label,
    value,
    options,
    onValueChange,
    className,
}: {
    label: string;
    value: Value;
    options: Option<Value>[];
    onValueChange: (value: Value) => void;
    className?: string;
}) {
    return (
        <ToggleGroup.Root
            type="single"
            aria-label={label}
            value={value}
            onValueChange={(next) => next && onValueChange(next as Value)}
            className={cn('inline-flex rounded-lg border bg-muted/50 p-0.5', className)}
        >
            {options.map(({ value: option, label: optionLabel, icon: Icon }) => (
                <ToggleGroup.Item
                    key={option}
                    value={option}
                    aria-label={optionLabel}
                    title={optionLabel}
                    className={cn(
                        'inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-muted-foreground transition-colors',
                        'hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                        'data-[state=on]:bg-surface data-[state=on]:text-foreground data-[state=on]:shadow-xs',
                    )}
                >
                    {Icon && <Icon className="size-3.5" />}
                    <span className={cn(Icon && 'hidden sm:inline')}>{optionLabel}</span>
                </ToggleGroup.Item>
            ))}
        </ToggleGroup.Root>
    );
}
