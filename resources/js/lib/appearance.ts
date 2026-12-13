import { useCallback, useEffect, useState } from 'react';

export type Appearance = 'light' | 'dark' | 'system';

const storageKey = 'platen.appearance';

function prefersDark() {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function apply(appearance: Appearance) {
    const dark = appearance === 'dark' || (appearance === 'system' && prefersDark());

    document.documentElement.classList.toggle('dark', dark);
}

export function useAppearance() {
    const [appearance, setAppearance] = useState<Appearance>('system');

    useEffect(() => {
        setAppearance((localStorage.getItem(storageKey) as Appearance | null) ?? 'system');
    }, []);

    useEffect(() => {
        if (appearance !== 'system') {
            return;
        }

        const media = window.matchMedia('(prefers-color-scheme: dark)');
        const follow = () => apply('system');

        media.addEventListener('change', follow);

        return () => media.removeEventListener('change', follow);
    }, [appearance]);

    const update = useCallback((next: Appearance) => {
        localStorage.setItem(storageKey, next);
        apply(next);
        setAppearance(next);
    }, []);

    return { appearance, update };
}
