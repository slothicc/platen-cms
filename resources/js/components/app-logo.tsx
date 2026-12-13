import { cn } from '@/lib/utils';

export function AppLogoMark({ className }: { className?: string }) {
    return (
        <svg viewBox="0 0 32 32" aria-hidden className={cn('size-8 shrink-0', className)}>
            <rect width="32" height="32" rx="8" className="fill-primary" />
            <rect x="8" y="7.5" width="16" height="4.5" rx="1.5" className="fill-primary-foreground" />
            <path
                d="M9.5 15h13a1.5 1.5 0 0 1 1.5 1.5v6a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 8 22.5v-6A1.5 1.5 0 0 1 9.5 15Z"
                className="fill-primary-foreground/55"
            />
        </svg>
    );
}

export function AppLogo({ className }: { className?: string }) {
    return (
        <span className={cn('inline-flex items-center gap-2.5', className)}>
            <AppLogoMark />
            <span className="text-[17px] font-semibold tracking-tight">Platen</span>
        </span>
    );
}
