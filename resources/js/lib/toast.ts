import { useSyncExternalStore } from 'react';

import type { Toast } from '@/types';

export type ToastAction = {
    label: string;
    onClick: () => void;
};

export type ActiveToast = Toast & {
    id: number;
    title?: string;
    actions?: ToastAction[];
    /** Milliseconds before the toast closes itself, or `null` to wait for the user. */
    duration: number | null;
};

type ToastInput = Toast & Partial<Pick<ActiveToast, 'title' | 'actions' | 'duration'>>;

const empty: ActiveToast[] = [];
let toasts: ActiveToast[] = empty;
let nextId = 1;
const listeners = new Set<() => void>();

function publish(next: ActiveToast[]) {
    toasts = next;
    listeners.forEach((listener) => listener());
}

/**
 * The admin's notification queue. Server flashes and client code (such as heartbeat
 * notices) both go through here so every toast looks and behaves the same.
 */
export const toast = {
    show(input: ToastInput) {
        const id = nextId++;
        const duration = input.duration !== undefined ? input.duration : input.actions?.length ? null : 5000;

        publish([...toasts, { ...input, id, duration }].slice(-5));

        return id;
    },
    success(message: string) {
        return toast.show({ kind: 'success', message });
    },
    error(message: string) {
        return toast.show({ kind: 'error', message });
    },
    info(message: string) {
        return toast.show({ kind: 'info', message });
    },
    dismiss(id: number) {
        publish(toasts.filter((toast) => toast.id !== id));
    },
};

function subscribe(listener: () => void) {
    listeners.add(listener);

    return () => listeners.delete(listener);
}

export function useToasts() {
    return useSyncExternalStore(
        subscribe,
        () => toasts,
        () => empty,
    );
}
