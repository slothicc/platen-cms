import { http } from '@inertiajs/react';
import { useCallback, useEffect, useRef, useState } from 'react';

export type SaveStatus = 'saved' | 'unsaved' | 'saving' | 'error' | 'conflict';

const DELAY = 1500;

/**
 * Keeps the editor's content in the page's working copy, a moment after each change. Saving a version
 * remounts the editor on the new draft, so a hook instance only ever autosaves onto one base revision.
 */
export function useAutosave(url: string, baseRevisionId: number, content: unknown, initiallySaved: boolean) {
    const [status, setStatus] = useState<SaveStatus>(initiallySaved ? 'saved' : 'unsaved');
    const [savedAt, setSavedAt] = useState<string | null>(null);
    const saved = useRef(JSON.stringify(content));
    const pending = useRef<string | null>(null);
    const inFlight = useRef(false);

    const save = useCallback(async () => {
        const body = pending.current;
        if (body === null || inFlight.current) {
            return;
        }

        pending.current = null;
        inFlight.current = true;
        setStatus('saving');

        try {
            const response = await http.getClient().request({
                method: 'put',
                url,
                data: { base_revision_id: baseRevisionId, content: JSON.parse(body) },
                headers: { Accept: 'application/json' },
            });

            saved.current = body;
            setSavedAt((JSON.parse(response.data) as { savedAt: string }).savedAt);
            setStatus(pending.current === null ? 'saved' : 'unsaved');
        } catch (error) {
            // Failed requests reject with the response (`HttpResponseError`); network failures without one.
            const conflict = (error as { response?: { status?: number } }).response?.status === 409;
            setStatus(conflict ? 'conflict' : 'error');
            if (conflict) {
                return;
            }
            pending.current ??= body;
        } finally {
            inFlight.current = false;
        }

        if (pending.current !== null) {
            void save();
        }
    }, [url, baseRevisionId]);

    useEffect(() => {
        const body = JSON.stringify(content);
        if (body === saved.current && pending.current === null) {
            return;
        }

        pending.current = body;
        setStatus((current) => (current === 'conflict' ? current : 'unsaved'));
        const timer = setTimeout(() => void save(), DELAY);

        return () => clearTimeout(timer);
    }, [content, save]);

    useEffect(() => {
        const warn = (event: BeforeUnloadEvent) => {
            if (pending.current !== null || inFlight.current) {
                event.preventDefault();
            }
        };
        window.addEventListener('beforeunload', warn);

        return () => window.removeEventListener('beforeunload', warn);
    }, []);

    return { status, savedAt, flush: save };
}
