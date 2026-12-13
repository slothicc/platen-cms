import { Badge } from '@/components/ui/badge';
import type { PageDocument } from '@/types';

export function PageStatus({ page }: { page: PageDocument }) {
    return page.published_revision_id ? <Badge tone="success">Published</Badge> : <Badge>Draft</Badge>;
}
