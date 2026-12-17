import { Archive, LoaderCircle, Trash2 } from 'lucide-react';
import { type ReactNode, useState } from 'react';

import { Dialog } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import type { IncomingRequest } from '@/locking/heartbeat';

/** Asks the editor what becomes of their unsaved changes before someone else takes over. */
export function HandoverDialog({
    request,
    noun,
    onChoose,
    onClose,
}: {
    request: IncomingRequest | null;
    noun: string;
    onChoose: (resolution: 'keep' | 'discard') => Promise<void>;
    onClose: () => void;
}) {
    const [busy, setBusy] = useState<'keep' | 'discard' | null>(null);

    const choose = async (resolution: 'keep' | 'discard') => {
        setBusy(resolution);
        try {
            await onChoose(resolution);
        } finally {
            setBusy(null);
        }
    };

    return (
        <Dialog
            open={request !== null}
            onOpenChange={(open) => !open && !busy && onClose()}
            title={`Hand over to ${request?.requester ?? 'them'}?`}
            description={`You'll see the ${noun} read-only while they edit it. What should happen to your changes that aren't saved as a version yet?`}
        >
            <div className="grid gap-3">
                <Choice
                    icon={busy === 'keep' ? <LoaderCircle className="animate-spin" /> : <Archive />}
                    title="Keep my changes"
                    description="Saved as a new version first, so they carry on from your work."
                    disabled={busy !== null}
                    onClick={() => void choose('keep')}
                />
                <Choice
                    icon={busy === 'discard' ? <LoaderCircle className="animate-spin" /> : <Trash2 />}
                    title="Discard my changes"
                    description="They start from the last saved version."
                    destructive
                    disabled={busy !== null}
                    onClick={() => void choose('discard')}
                />
            </div>
        </Dialog>
    );
}

function Choice({
    icon,
    title,
    description,
    destructive = false,
    disabled,
    onClick,
}: {
    icon: ReactNode;
    title: string;
    description: string;
    destructive?: boolean;
    disabled: boolean;
    onClick: () => void;
}) {
    return (
        <button
            type="button"
            disabled={disabled}
            onClick={onClick}
            className={cn(
                'flex cursor-pointer items-start gap-3 rounded-lg border bg-surface p-4 text-left transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-60',
                'focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                '[&_svg]:mt-0.5 [&_svg]:size-4 [&_svg]:shrink-0',
                destructive ? '[&_svg]:text-destructive' : '[&_svg]:text-primary',
            )}
        >
            {icon}
            <span>
                <span className="block text-sm font-medium">{title}</span>
                <span className="mt-0.5 block text-[13px] text-muted-foreground">{description}</span>
            </span>
        </button>
    );
}
