import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import type { Editor } from '@/locking/heartbeat';

/** Shows that someone has a document open for editing. */
export function EditingBadge({ editor }: { editor: Editor }) {
    return (
        <Badge tone="primary" className="relative gap-1.5 pl-1" title={`${editor.name} is editing`}>
            <Avatar name={editor.name} className="size-4 text-[8px]" />
            <span className="max-w-32 truncate">{editor.name}</span>
            <span className="sr-only">is editing</span>
        </Badge>
    );
}
