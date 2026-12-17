import { Upload } from 'lucide-react';
import { type DragEvent, type ReactNode, useState } from 'react';

import { cn } from '@/lib/utils';

const carriesFiles = (event: DragEvent) => event.dataTransfer.types.includes('Files');

/** Takes files dropped anywhere over its children, showing where they'll go while they're dragged over. */
export function DropZone({
    disabled = false,
    onFiles,
    className,
    children,
}: {
    disabled?: boolean;
    onFiles: (files: File[]) => void;
    className?: string;
    children: ReactNode;
}) {
    const [over, setOver] = useState(false);

    if (disabled) {
        return <div className={className}>{children}</div>;
    }

    return (
        <div
            className={cn('relative', className)}
            onDragOver={(event) => {
                if (carriesFiles(event)) {
                    event.preventDefault();
                    setOver(true);
                }
            }}
            onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                    setOver(false);
                }
            }}
            onDrop={(event) => {
                if (carriesFiles(event)) {
                    event.preventDefault();
                    setOver(false);
                    onFiles([...event.dataTransfer.files]);
                }
            }}
        >
            {children}
            {over && (
                <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-xl border-2 border-dashed border-primary bg-primary/10 backdrop-blur-[1px]">
                    <p className="flex items-center gap-2 rounded-lg bg-surface px-3 py-2 text-sm font-medium shadow-sm">
                        <Upload className="size-4 text-primary" />
                        Drop to upload
                    </p>
                </div>
            )}
        </div>
    );
}
