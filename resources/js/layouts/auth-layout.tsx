import { Link } from '@inertiajs/react';
import type { ReactNode } from 'react';

import { AppLogo } from '@/components/app-logo';
import { Toaster } from '@/components/ui/toaster';

/**
 * The frame for signed-out screens: a single centered card on a quiet background.
 */
export default function AuthLayout({ children }: { children: ReactNode }) {
    return (
        <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-background px-4 py-12">
            <div
                aria-hidden
                className="pointer-events-none absolute inset-0 [background-image:linear-gradient(var(--color-border)_1px,transparent_1px),linear-gradient(90deg,var(--color-border)_1px,transparent_1px)] [background-size:48px_48px] opacity-50 [mask-image:radial-gradient(ellipse_at_center,black_10%,transparent_70%)]"
            />
            <div className="relative w-full max-w-sm">
                <Link href="/" className="mb-8 flex justify-center">
                    <AppLogo />
                </Link>
                {children}
            </div>
            <Toaster />
        </div>
    );
}

export function AuthCard({
    title,
    description,
    children,
}: {
    title: string;
    description?: ReactNode;
    children: ReactNode;
}) {
    return (
        <div className="rounded-2xl border bg-surface p-7 shadow-xl shadow-black/[0.04]">
            <div className="mb-6 text-center">
                <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
                {description && <p className="mt-1.5 text-sm text-muted-foreground">{description}</p>}
            </div>
            {children}
        </div>
    );
}
