import { CircleAlert, CircleCheck, Info } from 'lucide-react';
import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

const tones = {
    info: { icon: Info, className: 'border-primary/20 bg-accent text-accent-foreground' },
    success: { icon: CircleCheck, className: 'border-success/25 bg-success/10 text-success' },
    error: { icon: CircleAlert, className: 'border-destructive/25 bg-destructive/10 text-destructive' },
};

export function Alert({
    tone = 'info',
    children,
    className,
}: {
    tone?: keyof typeof tones;
    children: ReactNode;
    className?: string;
}) {
    const { icon: Icon, className: toneClasses } = tones[tone];

    return (
        <div role="status" className={cn('flex gap-2.5 rounded-lg border px-3.5 py-3 text-sm', toneClasses, className)}>
            <Icon className="mt-px size-4 shrink-0" />
            <div className="text-foreground/90">{children}</div>
        </div>
    );
}
