import { Head, Link } from '@inertiajs/react';
import { Library, Pencil, Plus } from 'lucide-react';
import { DynamicIcon, type IconName } from 'lucide-react/dynamic';
import type { ReactNode } from 'react';

import { pagesHandle, recordsUrl } from '@/collections/schema';

import { PageHeader } from '@/components/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Table, TableCell, TableHead, TableRow } from '@/components/ui/table';
import AdminLayout from '@/layouts/admin-layout';
import { formatDate } from '@/lib/utils';

type CollectionSummary = {
    handle: string;
    name: string;
    icon: string | null;
    source: 'core' | 'app' | 'package';
    fields: number;
    records: number;
    updatedAt: string;
};

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

export default function CollectionsIndex({ collections }: { collections: CollectionSummary[] }) {
    const create = (
        <Button asChild>
            <Link href="/admin/collections/create">
                <Plus />
                New collection
            </Link>
        </Button>
    );

    return (
        <>
            <Head title="Collections" />
            <PageHeader
                title="Collections"
                description="Content types, such as posts, team members or events, and the fields their records have. Pages holds the fields every page has."
                actions={create}
            />

            <Card className="overflow-hidden">
                {collections.length === 0 ? (
                    <EmptyState
                        icon={Library}
                        title="No collections yet"
                        description="Create one for each kind of repeating content on the site."
                        action={create}
                    />
                ) : (
                    <Table>
                        <thead>
                            <tr>
                                <TableHead>Collection</TableHead>
                                <TableHead className="hidden sm:table-cell">Fields</TableHead>
                                <TableHead className="hidden sm:table-cell">Records</TableHead>
                                <TableHead className="hidden md:table-cell">Updated</TableHead>
                                <TableHead className="w-0">
                                    <span className="sr-only">Actions</span>
                                </TableHead>
                            </tr>
                        </thead>
                        <tbody>
                            {collections.map((collection) => (
                                <TableRow key={collection.handle}>
                                    <TableCell className="w-full max-w-0">
                                        <div className="flex items-center gap-3">
                                            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border bg-muted text-muted-foreground">
                                                <DynamicIcon
                                                    name={(collection.icon ?? 'library') as IconName}
                                                    className="size-4"
                                                    fallback={() => <Library className="size-4" />}
                                                />
                                            </span>
                                            <div className="min-w-0">
                                                <p className="flex items-center gap-2 font-medium">
                                                    <Link
                                                        href={recordsUrl(collection.handle)}
                                                        className="truncate hover:underline"
                                                    >
                                                        {collection.name}
                                                    </Link>
                                                    {collection.source === 'core' && <Badge>Built in</Badge>}
                                                </p>
                                                <p className="truncate font-mono text-[12px] text-muted-foreground">
                                                    {collection.handle}
                                                </p>
                                            </div>
                                        </div>
                                    </TableCell>
                                    <TableCell className="hidden text-muted-foreground sm:table-cell">
                                        {plural(collection.fields, 'field')}
                                    </TableCell>
                                    <TableCell className="hidden text-muted-foreground sm:table-cell">
                                        {plural(
                                            collection.records,
                                            collection.handle === pagesHandle ? 'page' : 'record',
                                        )}
                                    </TableCell>
                                    <TableCell className="hidden text-muted-foreground md:table-cell">
                                        {formatDate(collection.updatedAt)}
                                    </TableCell>
                                    <TableCell>
                                        <Button asChild variant="ghost" size="sm">
                                            <Link
                                                href={`/admin/collections/${collection.handle}/edit`}
                                                aria-label={`Edit the ${collection.name} fields`}
                                            >
                                                <Pencil />
                                                <span className="hidden sm:inline">Fields</span>
                                            </Link>
                                        </Button>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </tbody>
                    </Table>
                )}
            </Card>
        </>
    );
}

CollectionsIndex.layout = (page: ReactNode) => <AdminLayout>{page}</AdminLayout>;
