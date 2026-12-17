import { CircleAlert, CircleCheck, LoaderCircle, X } from 'lucide-react';

import { cn } from '@/lib/utils';

import type { Upload } from './uploads';

/** Files on their way into the library, with their progress or why they were turned down. */
export function UploadList({ uploads, onDismiss }: { uploads: Upload[]; onDismiss: (id: number) => void }) {
    if (uploads.length === 0) {
        return null;
    }

    return (
        <ul className="grid gap-2" aria-label="Uploads" aria-live="polite">
            {uploads.map((upload) => (
                <li key={upload.id} className="flex items-start gap-3 rounded-lg border bg-surface px-3 py-2.5 text-sm">
                    <span className="mt-0.5 shrink-0">
                        {upload.status === 'failed' ? (
                            <CircleAlert className="size-4 text-destructive" />
                        ) : upload.status === 'done' ? (
                            <CircleCheck className="size-4 text-success" />
                        ) : (
                            <LoaderCircle className="size-4 animate-spin text-muted-foreground" />
                        )}
                    </span>
                    <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{upload.name}</p>
                        {upload.status === 'failed' ? (
                            <p className="text-[13px] text-destructive">{upload.error}</p>
                        ) : (
                            <div
                                className="mt-1.5 h-1 overflow-hidden rounded-full bg-muted"
                                role="progressbar"
                                aria-valuenow={upload.progress}
                                aria-valuemin={0}
                                aria-valuemax={100}
                                aria-label={`Uploading ${upload.name}`}
                            >
                                <div
                                    className={cn(
                                        'h-full rounded-full bg-primary transition-[width]',
                                        upload.status === 'done' && 'bg-success',
                                    )}
                                    style={{ width: `${upload.progress}%` }}
                                />
                            </div>
                        )}
                    </div>
                    {upload.status === 'failed' && (
                        <button
                            type="button"
                            onClick={() => onDismiss(upload.id)}
                            aria-label={`Dismiss ${upload.name}`}
                            className="-m-1 cursor-pointer rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                        >
                            <X className="size-4" />
                        </button>
                    )}
                </li>
            ))}
        </ul>
    );
}
