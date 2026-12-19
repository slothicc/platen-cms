import { FileText, Film, Type } from 'lucide-react';

import { cn } from '@/lib/utils';

import { imageSource, type MediaItem } from './types';

/** A square preview of a library item: the image itself, or an icon for videos and documents. */
export function MediaThumbnail({
    item,
    size = 320,
    className,
}: {
    item: MediaItem;
    /** The width in pixels the preview is shown at, to pick a fitting image size. */
    size?: number;
    className?: string;
}) {
    if (item.kind === 'image') {
        return (
            <img
                src={imageSource(item, size)}
                alt=""
                loading="lazy"
                className={cn('size-full bg-muted object-cover', className)}
                style={
                    item.focalPoint
                        ? { objectPosition: `${item.focalPoint.x * 100}% ${item.focalPoint.y * 100}%` }
                        : undefined
                }
            />
        );
    }

    const Icon = item.kind === 'video' ? Film : item.kind === 'font' ? Type : FileText;

    return (
        <div
            className={cn(
                'flex size-full flex-col items-center justify-center gap-2 bg-muted p-3 text-muted-foreground',
                className,
            )}
        >
            <Icon className="size-6" />
            <span className="max-w-full truncate font-mono text-[11px] uppercase">
                {item.filename.split('.').pop()}
            </span>
        </div>
    );
}
