import { http, router } from '@inertiajs/react';
import { useCallback, useEffect, useRef, useState } from 'react';

export type SaveStatus = 'saved' | 'unsaved' | 'saving' | 'error' | 'conflict';

const DELAY = 1500;

/**
 * Keeps the editor's content in the document's working copy, a moment after each change. Saving a version
 * remounts the editor on the new draft, so a hook instance only ever autosaves onto one base revision.
 * `key` names the field the content is sent as, such as `content` for a page or `fields` for a record.
 */
export function useAutosave(
    url: string,
    baseRevisionId: number,
    content: unknown,
    initiallySaved: boolean,
    key = 'content',
) {
    const [status, setStatus] = useState<SaveStatus>(initiallySaved ? 'saved' : 'unsaved');
    const [savedAt, setSavedAt] = useState<string | null>(null);
    const saved = useRef(JSON.stringify(content));
    const pending = useRef<string | null>(null);
    const inFlight = useRef<Promise<void> | null>(null);

    const save = useCallback(async (): Promise<void> => {
        const body = pending.current;
        if (body === null || inFlight.current) {
            return;
        }

        pending.current = null;
        setStatus('saving');

        const request = (async () => {
            try {
                const response = await http.getClient().request({
                    method: 'put',
                    url,
                    data: { base_revision_id: baseRevisionId, [key]: JSON.parse(body) },
                    headers: { Accept: 'application/json' },
                });

                saved.current = body;
                setSavedAt((JSON.parse(response.data) as { savedAt: string }).savedAt);
                setStatus(pending.current === null ? 'saved' : 'unsaved');

                return true;
            } catch (error) {
                // Failed requests reject with the response (`HttpResponseError`); network failures without one.
                const status = (error as { response?: { status?: number } }).response?.status;
                if (status === 423) {
                    // Someone else has the document now: reloading shows it read-only, with who has it...
                    router.reload();
                    return false;
                }
                if (status === 409) {
                    setStatus('conflict');
                    return false;
                }
                // Kept for the next change or "Try again", rather than retried straight away...
                setStatus('error');
                pending.current ??= body;

                return false;
            }
        })();

        inFlight.current = request.then(() => {});
        const carryOn = await request;
        inFlight.current = null;

        if (carryOn && pending.current !== null) {
            await save();
        }
    }, [url, baseRevisionId, key]);

    /** Saves any changes still waiting, and resolves once the working copy has them. */
    const flush = useCallback(async () => {
        while (inFlight.current) {
            await inFlight.current;
        }
        await save();
    }, [save]);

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

    return { status, savedAt, flush };
}
