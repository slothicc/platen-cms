import { Badge } from '@/components/ui/badge';
import type { PageDocument } from '@/types';

/** Whether a document, such as a page or a record, has been published. */
export function PageStatus({ page }: { page: Pick<PageDocument, 'published_revision_id'> }) {
    return page.published_revision_id ? <Badge tone="success">Published</Badge> : <Badge>Draft</Badge>;
}
