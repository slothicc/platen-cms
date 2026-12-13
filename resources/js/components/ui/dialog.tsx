import { X } from 'lucide-react';
import { Dialog as DialogPrimitive } from 'radix-ui';
import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

type DialogProps = {
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
    trigger?: ReactNode;
    title: string;
    description?: ReactNode;
    className?: string;
    children: ReactNode;
};

/** A modal panel for a focused task, such as picking a block or naming a version. */
export function Dialog({ open, onOpenChange, trigger, title, description, className, children }: DialogProps) {
    return (
        <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
            {trigger && <DialogPrimitive.Trigger asChild>{trigger}</DialogPrimitive.Trigger>}
            <DialogPrimitive.Portal>
                <DialogPrimitive.Overlay className="fixed inset-0 z-50 animate-fade-in bg-black/40 backdrop-blur-[2px]" />
                <DialogPrimitive.Content
                    className={cn(
                        'fixed top-1/2 left-1/2 z-50 grid max-h-[calc(100%-2rem)] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 animate-dialog-in grid-rows-[auto_minmax(0,1fr)] rounded-xl border bg-surface shadow-2xl',
                        className,
                    )}
                >
                    <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-4">
                        <div>
                            <DialogPrimitive.Title className="text-base font-semibold">{title}</DialogPrimitive.Title>
                            {description ? (
                                <DialogPrimitive.Description className="mt-1 text-sm text-muted-foreground">
                                    {description}
                                </DialogPrimitive.Description>
                            ) : (
                                <DialogPrimitive.Description className="sr-only">{title}</DialogPrimitive.Description>
                            )}
                        </div>
                        <DialogPrimitive.Close className="-mt-1 -mr-2 inline-flex size-8 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground">
                            <X className="size-4" />
                            <span className="sr-only">Close</span>
                        </DialogPrimitive.Close>
                    </div>
                    <div className="overflow-y-auto px-6 pb-6">{children}</div>
                </DialogPrimitive.Content>
            </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
    );
}

export const DialogClose = DialogPrimitive.Close;
