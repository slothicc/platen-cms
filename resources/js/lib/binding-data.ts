import { http, router } from '@inertiajs/react';
import { useEffect, useMemo, useSyncExternalStore } from 'react';

import type { BindingData, CollectionData } from '@/blocks/binding';

type Entry = CollectionData | 'loading' | 'failed';

const cache = new Map<string, Entry>();
const listeners = new Set<() => void>();
let version = 0;

function changed() {
    version += 1;
    listeners.forEach((listener) => listener());
}

// Records change between visits, such as after editing one: load them afresh on every page.
router.on('navigate', () => cache.clear());

function load(handle: string) {
    if (cache.has(handle)) {
        return;
    }

    cache.set(handle, 'loading');
    http.getClient()
        .request({
            method: 'get',
            url: `/admin/collections/${handle}/binding-data`,
            headers: { Accept: 'application/json' },
        })
        .then(
            (response) => cache.set(handle, JSON.parse(response.data) as CollectionData),
            () => cache.set(handle, 'failed'),
        )
        .finally(changed);
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

/** The fields and records of the collections named, as they load. Shared by every preview and form. */
export function useBindingData(handles: string[]): BindingData {
    const current = useSyncExternalStore(subscribe, () => version);
    const key = handles.join(',');

    useEffect(() => {
        key.split(',').filter(Boolean).forEach(load);
    }, [key]);

    return useMemo(() => {
        void current;
        return Object.fromEntries(
            key
                .split(',')
                .filter(Boolean)
                .map((handle) => {
                    const entry = cache.get(handle);
                    return [handle, typeof entry === 'object' ? entry : undefined];
                }),
        );
    }, [key, current]);
}

/** Whether a collection couldn't be loaded, so forms can say so rather than wait forever. */
export function bindingDataFailed(handle: string) {
    return cache.get(handle) === 'failed';
}
