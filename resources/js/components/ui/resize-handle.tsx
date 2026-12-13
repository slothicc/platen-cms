import { type KeyboardEvent, type PointerEvent, useCallback, useEffect, useState } from 'react';

import { cn } from '@/lib/utils';

type Options = { storageKey: string; initial: number; min: number; max: number };

/** A panel width the user can drag, remembered between visits. */
export function usePanelWidth({ storageKey, initial, min, max }: Options) {
    const [width, setWidth] = useState(initial);

    useEffect(() => {
        const stored = Number(localStorage.getItem(storageKey));
        if (stored >= min && stored <= max) {
            setWidth(stored);
        }
    }, [storageKey, min, max]);

    const resize = useCallback(
        (next: number) => {
            const clamped = Math.round(Math.min(max, Math.max(min, next)));
            setWidth(clamped);
            localStorage.setItem(storageKey, String(clamped));
        },
        [storageKey, min, max],
    );

    return { width, resize, min, max, initial };
}

type ResizeHandleProps = {
    panel: ReturnType<typeof usePanelWidth>;
    /** Which edge of the panel the handle sits on. Dragging away from the panel makes it wider. */
    edge: 'left' | 'right';
    label: string;
    className?: string;
};

/**
 * A drag handle on a panel's edge. A cover goes over the page while dragging, so iframes underneath
 * can't swallow the pointer. Double-click resets the width; arrow keys nudge it.
 */
export function ResizeHandle({ panel, edge, label, className }: ResizeHandleProps) {
    const [dragging, setDragging] = useState(false);
    const direction = edge === 'left' ? -1 : 1;

    const start = (event: PointerEvent<HTMLDivElement>) => {
        event.preventDefault();
        const startX = event.clientX;
        const startWidth = panel.width;
        setDragging(true);

        const move = (moveEvent: globalThis.PointerEvent) =>
            panel.resize(startWidth + (moveEvent.clientX - startX) * direction);
        const stop = () => {
            setDragging(false);
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', stop);
        };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', stop);
    };

    const nudge = (event: KeyboardEvent<HTMLDivElement>) => {
        const step = event.shiftKey ? 48 : 16;
        if (event.key === 'ArrowLeft') panel.resize(panel.width - step * direction);
        else if (event.key === 'ArrowRight') panel.resize(panel.width + step * direction);
        else return;
        event.preventDefault();
    };

    return (
        <>
            <div
                role="separator"
                aria-orientation="vertical"
                aria-label={label}
                aria-valuenow={panel.width}
                aria-valuemin={panel.min}
                aria-valuemax={panel.max}
                tabIndex={0}
                onPointerDown={start}
                onDoubleClick={() => panel.resize(panel.initial)}
                onKeyDown={nudge}
                className={cn(
                    'group absolute inset-y-0 z-10 w-2 cursor-col-resize touch-none focus-visible:outline-none',
                    edge === 'left' ? '-left-1' : '-right-1',
                    className,
                )}
            >
                <span
                    className={cn(
                        'absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 transition-colors',
                        'group-hover:bg-primary/40 group-focus-visible:bg-primary',
                        dragging && 'bg-primary',
                    )}
                />
            </div>
            {dragging && <div className="fixed inset-0 z-50 cursor-col-resize" />}
        </>
    );
}
