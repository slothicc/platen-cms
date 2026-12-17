import { http, router } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';

import { toast } from '@/lib/toast';
import {
    type Editor,
    type IncomingRequest,
    intervals,
    type LockState,
    releaseLock,
    type SentRequest,
    useHeartbeat,
} from '@/locking/heartbeat';

type Reply = { answer: 'accept'; resolution: 'keep' | 'discard' } | { answer: 'deny' };

/**
 * For the editor holding a document's lock: keeps it alive, asks about each request for it in a toast, and
 * lets go when the editor closes. If the lock is lost, such as after a long sleep, the screen reloads to
 * show who has it now.
 */
export function useHeldLock(documentId: string, noun: string) {
    const [incoming, setIncoming] = useState<IncomingRequest[]>([]);
    const [answering, setAnswering] = useState<IncomingRequest | null>(null);
    const toasts = useRef(new Map<number, number>());
    const handingOver = useRef(false);

    useHeartbeat({ editing: documentId }, incoming.length > 0 ? intervals.waiting : intervals.editing, (beat) => {
        if (beat.lock && !beat.lock.mine) {
            router.reload();
            return;
        }
        setIncoming(beat.incoming.filter((request) => request.documentId === documentId));
    });

    const reply = async (request: IncomingRequest, body: Reply) => {
        try {
            await http.getClient().request({
                method: 'put',
                url: `/admin/lock-requests/${request.id}`,
                data: body,
                headers: { Accept: 'application/json' },
            });
        } catch {
            toast.info(`${request.requester}'s request has already closed.`);
            return false;
        } finally {
            setIncoming((current) => current.filter((item) => item.id !== request.id));
        }

        return true;
    };

    useEffect(() => {
        const open = new Set(incoming.map((request) => request.id));

        for (const [requestId, toastId] of toasts.current) {
            if (!open.has(requestId)) {
                toast.dismiss(toastId);
                toasts.current.delete(requestId);
            }
        }

        for (const request of incoming) {
            if (toasts.current.has(request.id)) {
                continue;
            }
            const toastId = toast.show({
                kind: 'info',
                title: `${request.requester} wants to edit this ${noun}`,
                message: 'Hand it over, or carry on editing.',
                actions: [
                    { label: 'Hand over…', onClick: () => setAnswering(request) },
                    {
                        label: 'Keep editing',
                        onClick: () => {
                            void reply(request, { answer: 'deny' });
                            toast.info(`We've let ${request.requester} know.`);
                        },
                    },
                ],
            });
            toasts.current.set(request.id, toastId);
        }
    }, [incoming, noun]);

    useEffect(() => {
        if (answering && !handingOver.current && !incoming.some((request) => request.id === answering.id)) {
            setAnswering(null);
            toast.info(`${answering.requester}'s request has closed.`);
        }
    }, [incoming, answering]);

    useEffect(() => {
        const release = () => releaseLock(documentId);
        window.addEventListener('pagehide', release);

        return () => {
            window.removeEventListener('pagehide', release);
            release();
        };
    }, [documentId]);

    return {
        answering,
        /** Hands the document over, after `flush` has kept the latest unsaved changes. */
        handOver: async (resolution: 'keep' | 'discard', flush: () => Promise<void>) => {
            if (!answering) {
                return;
            }
            handingOver.current = true;
            if (resolution === 'keep') {
                await flush();
            }
            if (await reply(answering, { answer: 'accept', resolution })) {
                toast.success(`${answering.requester} is editing this ${noun} now.`);
                router.reload();
            }
            handingOver.current = false;
            setAnswering(null);
        },
        /** Closes the dialog without answering, offering the request again in a fresh toast. */
        dismiss: () => {
            if (answering) {
                toasts.current.delete(answering.id);
                setIncoming((current) => [...current]);
            }
            setAnswering(null);
        },
    };
}

/**
 * For everyone else looking at a document someone is editing: follows who has it, and asks them to hand it
 * over. Once they do, or simply leave, the screen reloads ready to edit.
 */
export function useWatchedLock(documentId: string, initial: LockState) {
    const [holder, setHolder] = useState<Editor | null>(initial.holder);
    const [request, setRequest] = useState<SentRequest | null>(initial.request);
    const [asking, setAsking] = useState(false);
    const waiting = request?.status === 'pending';

    useHeartbeat(
        { watching: [documentId], requests: waiting ? [request.id] : [] },
        waiting ? intervals.waiting : intervals.watching,
        (beat) => {
            const current = beat.editors[documentId] ?? null;
            const answer = beat.requests.find((sent) => sent.id === request?.id);
            const name = holder?.name ?? 'The editor';

            if (answer?.status === 'accepted' || (waiting && !current)) {
                toast.success(`${name} handed it over. It's yours to edit.`);
                router.reload();
                return;
            }

            if (answer?.status === 'denied') {
                toast.info(`${name} is carrying on editing for now.`);
            } else if (answer?.status === 'expired') {
                toast.info(`${name} didn't answer. Try again in a moment.`);
            }
            if (answer && answer.status !== 'pending') {
                setRequest(null);
            }
            setHolder(current);
        },
    );

    const ask = async () => {
        setAsking(true);
        try {
            const response = await http.getClient().request({
                method: 'post',
                url: `/admin/documents/${documentId}/lock-requests`,
                headers: { Accept: 'application/json' },
            });
            setRequest(JSON.parse(response.data) as SentRequest);
        } catch (error) {
            // 409: nobody is editing it any more, so it can simply be opened...
            if ((error as { response?: { status?: number } }).response?.status === 409) {
                router.reload();
            } else {
                toast.error("Couldn't send your request. Try again.");
            }
        } finally {
            setAsking(false);
        }
    };

    return { holder, waiting, asking, ask, startEditing: () => router.reload() };
}

/** Who is editing each of `documentIds`, for lists, kept up to date while the list is open. */
export function useEditors(initial: Record<string, Editor>, documentIds: string[]) {
    const [editors, setEditors] = useState(initial);

    useEffect(() => setEditors(initial), [initial]);
    useHeartbeat({ watching: documentIds }, intervals.list, (beat) => setEditors(beat.editors));

    return editors;
}
