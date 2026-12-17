import { http } from '@inertiajs/react';
import { useCallback, useRef, useState } from 'react';

import { formatBytes, type MediaItem, maxUploadBytes } from './types';

export type Upload = {
    id: number;
    name: string;
    /** From 0 to 100. */
    progress: number;
    status: 'waiting' | 'uploading' | 'done' | 'failed';
    error?: string;
};

let nextId = 1;

/** Why the server turned an upload down, in words people can act on. */
function problem(error: unknown) {
    const response = (error as { response?: { status: number; data: unknown } }).response;
    if (!response) {
        return 'The upload was interrupted. Check your connection and try again.';
    }
    if (response.status === 413) {
        return `This file is larger than ${formatBytes(maxUploadBytes)}.`;
    }
    if (response.status === 403) {
        return "Your role can't upload files.";
    }

    try {
        const body = (typeof response.data === 'string' ? JSON.parse(response.data) : response.data) as {
            errors?: Record<string, string[]>;
            message?: string;
        };
        return body.errors?.file?.[0] ?? body.message ?? "The file couldn't be uploaded.";
    } catch {
        return "The file couldn't be uploaded.";
    }
}

/**
 * Uploads files to the media library one at a time, tracking each one's progress. `onUploaded` runs for
 * each file the library accepts.
 */
export function useUploads(onUploaded: (media: MediaItem) => void) {
    const [uploads, setUploads] = useState<Upload[]>([]);
    const queue = useRef(Promise.resolve());
    const latest = useRef(onUploaded);
    latest.current = onUploaded;

    const change = (id: number, changes: Partial<Upload>) =>
        setUploads((current) => current.map((upload) => (upload.id === id ? { ...upload, ...changes } : upload)));

    const send = async (id: number, file: File) => {
        change(id, { status: 'uploading' });
        const data = new FormData();
        data.append('file', file);

        try {
            const response = await http.getClient().request({
                method: 'post',
                url: '/admin/media',
                data,
                headers: { Accept: 'application/json' },
                onUploadProgress: (event) => change(id, { progress: event.percentage ?? 0 }),
            });
            change(id, { status: 'done', progress: 100 });
            latest.current(JSON.parse(response.data) as MediaItem);
            // Finished uploads make way for the next ones...
            setTimeout(() => setUploads((current) => current.filter((upload) => upload.id !== id)), 2500);
        } catch (error) {
            change(id, { status: 'failed', error: problem(error) });
        }
    };

    const upload = useCallback((files: Iterable<File>) => {
        for (const file of files) {
            const id = nextId++;
            const tooLarge = file.size > maxUploadBytes;
            setUploads((current) => [
                ...current,
                {
                    id,
                    name: file.name,
                    progress: 0,
                    status: tooLarge ? 'failed' : 'waiting',
                    error: tooLarge ? `This file is larger than ${formatBytes(maxUploadBytes)}.` : undefined,
                },
            ]);
            if (!tooLarge) {
                queue.current = queue.current.then(() => send(id, file));
            }
        }
    }, []);

    const dismiss = useCallback(
        (id: number) => setUploads((current) => current.filter((upload) => upload.id !== id)),
        [],
    );

    return { uploads, upload, dismiss };
}
