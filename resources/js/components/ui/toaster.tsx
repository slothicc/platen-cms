import { CircleAlert, CircleCheck, Info, X } from 'lucide-react';
import { useEffect } from 'react';

import { type ActiveToast, toast, useToasts } from '@/lib/toast';
import { cn } from '@/lib/utils';

const kinds = {
    success: { icon: CircleCheck, className: 'text-success' },
    error: { icon: CircleAlert, className: 'text-destructive' },
    info: { icon: Info, className: 'text-primary' },
};

export function Toaster() {
    const toasts = useToasts();

    return (
        <div
            aria-live="polite"
            className="pointer-events-none fixed inset-x-0 bottom-0 z-[60] flex flex-col items-center gap-2 p-4 sm:items-end sm:p-6"
        >
            {toasts.map((item) => (
                <ToastCard key={item.id} toast={item} />
            ))}
        </div>
    );
}

function ToastCard({ toast: item }: { toast: ActiveToast }) {
    const { icon: Icon, className } = kinds[item.kind];

    useEffect(() => {
        if (item.duration === null) {
            return;
        }

        const timer = window.setTimeout(() => toast.dismiss(item.id), item.duration);

        return () => window.clearTimeout(timer);
    }, [item.id, item.duration]);

    return (
        <div
            role={item.kind === 'error' ? 'alert' : 'status'}
            className="pointer-events-auto flex w-full max-w-sm animate-toast-in gap-3 rounded-xl border bg-surface p-4 shadow-lg shadow-black/5"
        >
            <Icon className={cn('mt-0.5 size-4.5 shrink-0', className)} />
            <div className="min-w-0 flex-1">
                {item.title && <p className="text-sm font-semibold">{item.title}</p>}
                <p className={cn('text-sm', item.title ? 'mt-0.5 text-muted-foreground' : 'text-foreground')}>
                    {item.message}
                </p>
                {item.actions && (
                    <div className="mt-3 flex gap-2">
                        {item.actions.map((action, index) => (
                            <button
                                key={action.label}
                                type="button"
                                onClick={() => {
                                    action.onClick();
                                    toast.dismiss(item.id);
                                }}
                                className={cn(
                                    'h-7 cursor-pointer rounded-md px-2.5 text-[13px] font-medium transition-colors',
                                    index === 0
                                        ? 'bg-primary text-primary-foreground hover:bg-primary-hover'
                                        : 'border border-input hover:bg-muted',
                                )}
                            >
                                {action.label}
                            </button>
                        ))}
                    </div>
                )}
            </div>
            <button
                type="button"
                onClick={() => toast.dismiss(item.id)}
                className="-m-1 size-6 shrink-0 cursor-pointer rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
                <X className="size-4" />
                <span className="sr-only">Dismiss</span>
            </button>
        </div>
    );
}
