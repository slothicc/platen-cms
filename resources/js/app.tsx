import '../css/app.css';
import { createInertiaApp, router } from '@inertiajs/react';

import { toast } from '@/lib/toast';

void createInertiaApp({
    serverHead: true,
    title: (title) => (title ? `${title} · Platen` : 'Platen'),
    progress: {
        color: 'var(--color-primary)',
    },
});

if (typeof window !== 'undefined') {
    router.on('flash', (event) => {
        const flashed = event.detail.flash.toast;

        if (flashed) {
            toast.show(flashed);
        }
    });
}

if (import.meta.env.DEV && typeof document !== 'undefined') {
    document.addEventListener('laravel:restarted', (event) => {
        event.preventDefault();
        router.reload();
    });
}
