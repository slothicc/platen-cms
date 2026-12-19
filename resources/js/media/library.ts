import { http } from '@inertiajs/react';
import { useEffect, useMemo, useSyncExternalStore } from 'react';

import type { MediaItem, MediaKind, Paginated } from './types';

/** Files already fetched, shared by every preview and field on the screen. */
const known = new Map<number, MediaItem>();
const missing = new Set<number>();
const listeners = new Set<() => void>();
let version = 0;

function publish() {
    version += 1;
    listeners.forEach((listener) => listener());
}

/** Adds files the screen already has, such as a fresh upload, so they aren't fetched again. */
export function rememberMedia(items: MediaItem[]) {
    items.forEach((item) => {
        known.set(item.id, item);
        missing.delete(item.id);
    });
    publish();
}

/** A file the screen has already fetched. */
export const knownMedia = (id: number) => known.get(id);

async function get<T>(params: Record<string, string | number | undefined>) {
    const query = new URLSearchParams(
        Object.entries(params).flatMap(([key, value]) => (value === undefined ? [] : [[key, String(value)]])),
    );
    const response = await http.getClient().request({
        method: 'get',
        url: `/admin/media/search?${query}`,
        headers: { Accept: 'application/json' },
    });

    return JSON.parse(response.data) as T;
}

export async function searchMedia(search: { q?: string; kind?: MediaKind; page?: number }) {
    const page = await get<Paginated<MediaItem>>({ q: search.q || undefined, kind: search.kind, page: search.page });
    rememberMedia(page.data);

    return page;
}

const pending = new Set<number>();

async function load(ids: number[]) {
    const wanted = ids.filter((id) => !known.has(id) && !missing.has(id) && !pending.has(id));
    if (wanted.length === 0) {
        return;
    }
    wanted.forEach((id) => pending.add(id));

    try {
        const { data } = await get<{ data: MediaItem[] }>({ ids: wanted.join(',') });
        const found = new Set(data.map((item) => item.id));
        // Removed files stay missing until the screen reloads, rather than being asked for again...
        wanted.filter((id) => !found.has(id)).forEach((id) => missing.add(id));
        rememberMedia(data);
    } finally {
        wanted.forEach((id) => pending.delete(id));
    }
}

/**
 * The files with these ids, fetched once and shared. Ids still loading are absent; `missing` lists ids
 * the library no longer has.
 */
export function useMediaItems(ids: number[]) {
    const key = ids.join(',');
    useEffect(() => {
        if (key) {
            load(key.split(',').map(Number)).catch(() => undefined);
        }
    }, [key]);

    const current = useSyncExternalStore(
        (listener) => {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        () => version,
    );

    return useMemo(() => {
        void current;
        const items = new Map<number, MediaItem>();
        const gone: number[] = [];
        key.split(',')
            .filter(Boolean)
            .map(Number)
            .forEach((id) => {
                const item = known.get(id);
                if (item) {
                    items.set(id, item);
                } else if (missing.has(id)) {
                    gone.push(id);
                }
            });

        return { items, missing: gone };
    }, [key, current]);
}

/** Reads a media field's value, which holds one id or a list of them. */
export function mediaValue(value: unknown): number[] {
    const ids = Array.isArray(value) ? value : [value];

    return ids.filter((id): id is number => typeof id === 'number' && Number.isInteger(id) && id > 0);
}
