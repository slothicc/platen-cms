/**
 * What is being dragged onto the canvas: a new block from the library, or a block already on the page.
 * Drag events only reveal their data on drop, so the editor keeps the payload here while dragging.
 */
import type { DragEvent as ReactDragEvent } from 'react';

export type DragPayload = { kind: 'new'; type: string } | { kind: 'move'; id: string };

export const dragMime = 'application/x-platen-block';

let current: DragPayload | null = null;

export const drag = {
    start(event: DragEvent | ReactDragEvent, payload: DragPayload) {
        current = payload;
        event.dataTransfer?.setData(dragMime, JSON.stringify(payload));
        if (event.dataTransfer) {
            event.dataTransfer.effectAllowed = payload.kind === 'new' ? 'copy' : 'move';
        }
    },
    end() {
        current = null;
    },
    get current() {
        return current;
    },
};
