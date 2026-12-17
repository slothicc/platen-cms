import { http } from '@inertiajs/react';
import { useEffect, useRef } from 'react';

export type Editor = { id: number; name: string };

export type RequestStatus = 'pending' | 'accepted' | 'denied' | 'expired' | 'cancelled';

export type SentRequest = { id: number; status: RequestStatus };

export type IncomingRequest = {
    id: number;
    documentId: string;
    documentTitle: string;
    requester: string;
    createdAt: string;
};

/** What an editor screen knows about its document's lock when it opens. */
export type LockState = { mine: boolean; holder: Editor | null; request: SentRequest | null };

export type Beat = {
    /** Whether this tab still holds the lock on the document it's editing. */
    lock: { mine: boolean } | null;
    /** Who is editing each watched document, by id. */
    editors: Record<string, Editor>;
    /** Requests waiting for this user to answer. */
    incoming: IncomingRequest[];
    /** News of the requests this tab sent. */
    requests: SentRequest[];
};

type BeatRequest = { editing?: string; watching?: string[]; requests?: number[] };

/** How often to beat: quickly while a request waits on either side, steadily while editing, slowly on lists. */
export const intervals = { waiting: 2500, editing: 10_000, watching: 10_000, list: 60_000 };

// A hidden tab only needs to keep its lock alive, well inside the two minutes a lock outlives its last beat...
const HIDDEN = 60_000;

/**
 * The admin's heartbeat, modelled on WordPress's: polls the server on an interval to keep the editor's lock
 * alive and hear about requests, answers and who is editing what. It beats at once when the tab comes back
 * into view.
 */
export function useHeartbeat(request: BeatRequest, interval: number, onBeat: (beat: Beat) => void) {
    const latest = useRef({ request, onBeat });
    latest.current = { request, onBeat };

    useEffect(() => {
        let timer: number | undefined;
        let running = false;
        let stopped = false;

        const beat = async () => {
            if (running) {
                return;
            }
            running = true;
            window.clearTimeout(timer);

            try {
                const response = await http.getClient().request({
                    method: 'post',
                    url: '/admin/heartbeat',
                    data: latest.current.request,
                    headers: { Accept: 'application/json' },
                });
                if (!stopped) {
                    latest.current.onBeat(JSON.parse(response.data) as Beat);
                }
            } catch {
                // A missed beat is fine: the next one catches up...
            } finally {
                running = false;
            }

            if (!stopped) {
                timer = window.setTimeout(beat, document.hidden ? Math.max(interval, HIDDEN) : interval);
            }
        };

        const onVisibility = () => {
            if (!document.hidden) {
                void beat();
            }
        };

        timer = window.setTimeout(beat, interval);
        document.addEventListener('visibilitychange', onVisibility);

        return () => {
            stopped = true;
            window.clearTimeout(timer);
            document.removeEventListener('visibilitychange', onVisibility);
        };
    }, [interval]);
}

/** Lets go of a document's lock, even as the page unloads, when the browser's own `fetch` is all that works. */
export function releaseLock(documentId: string) {
    const token = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]*)/)?.[1];

    void fetch(`/admin/documents/${documentId}/lock`, {
        method: 'DELETE',
        keepalive: true,
        credentials: 'same-origin',
        headers: { Accept: 'application/json', ...(token && { 'X-XSRF-TOKEN': decodeURIComponent(token) }) },
    }).catch(() => {});
}
