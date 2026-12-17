import { LoaderCircle, Lock, PenLine } from 'lucide-react';

import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { Editor } from '@/locking/heartbeat';

/** Explains why a document is read-only, and offers to ask its editor for it. */
export function LockBanner({
    holder,
    noun,
    waiting,
    asking,
    onAsk,
    onStart,
    className,
}: {
    holder: Editor | null;
    noun: string;
    waiting: boolean;
    asking: boolean;
    onAsk: () => void;
    onStart: () => void;
    className?: string;
}) {
    return (
        <div
            role="status"
            className={cn(
                'flex flex-wrap items-center gap-x-4 gap-y-3 rounded-lg border border-primary/20 bg-accent px-3.5 py-3 text-sm',
                className,
            )}
        >
            <div className="flex min-w-0 flex-1 items-center gap-3">
                {holder ? (
                    <Avatar name={holder.name} className="size-7" />
                ) : (
                    <Lock className="size-4 shrink-0 text-primary" />
                )}
                <p className="min-w-0 text-foreground/90">
                    {holder === null ? (
                        <>Nobody is editing this {noun} now.</>
                    ) : waiting ? (
                        <>
                            Waiting for <strong className="font-semibold">{holder.name}</strong> to hand this {noun}{' '}
                            over…
                        </>
                    ) : (
                        <>
                            <strong className="font-semibold">{holder.name}</strong> is editing this {noun}, so it's
                            read-only for you.
                        </>
                    )}
                </p>
            </div>
            {holder === null ? (
                <Button size="sm" onClick={onStart}>
                    <PenLine />
                    Start editing
                </Button>
            ) : (
                <Button size="sm" variant="outline" disabled={waiting || asking} onClick={onAsk}>
                    {waiting || asking ? <LoaderCircle className="animate-spin" /> : <PenLine />}
                    {waiting ? 'Request sent' : 'Request to edit'}
                </Button>
            )}
        </div>
    );
}
