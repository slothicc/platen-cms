import { Head, Link } from '@inertiajs/react';
import { Library, Plus, Settings2 } from 'lucide-react';
import type { ReactNode } from 'react';

import { PageHeader } from '@/components/page-header';
import { PageStatus } from '@/components/page-status';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Table, TableCell, TableHead, TableRow } from '@/components/ui/table';
import AdminLayout from '@/layouts/admin-layout';
import { formatDate } from '@/lib/utils';
import type { CollectionSummary, RecordDocument } from '@/types';

type Props = {
    collection: CollectionSummary;
    records: RecordDocument[];
    can: { create: boolean; manageCollection: boolean };
};

export default function RecordsIndex({ collection, records, can }: Props) {
    const base = `/admin/collections/${collection.handle}`;
    const create = can.create && (
        <Button asChild>
            <Link href={`${base}/records/create`}>
                <Plus />
                New {collection.singularName.toLowerCase()}
            </Link>
        </Button>
    );

    return (
        <>
            <Head title={collection.name} />
            <PageHeader
                title={collection.name}
                actions={
                    <>
                        {can.manageCollection && (
                            <Button asChild variant="outline">
                                <Link href={`${base}/edit`}>
                                    <Settings2 />
                                    Fields
                                </Link>
                            </Button>
                        )}
                        {create}
                    </>
                }
            />

            <Card className="overflow-hidden">
                {records.length === 0 ? (
                    <EmptyState
                        icon={Library}
                        title={`No ${collection.name.toLowerCase()} yet`}
                        description={`Each ${collection.singularName.toLowerCase()} you add appears here.`}
                        action={create}
                    />
                ) : (
                    <Table>
                        <thead>
                            <tr>
                                <TableHead>Title</TableHead>
                                <TableHead className="hidden sm:table-cell">Status</TableHead>
                                <TableHead className="hidden md:table-cell">Updated</TableHead>
                            </tr>
                        </thead>
                        <tbody>
                            {records.map((record) => (
                                <TableRow key={record.id}>
                                    <TableCell className="w-full max-w-0">
                                        <Link
                                            href={`${base}/records/${record.id}/edit`}
                                            className="block truncate font-medium hover:underline"
                                        >
                                            {record.title}
                                        </Link>
                                        <p className="truncate font-mono text-[12px] text-muted-foreground">
                                            {collection.routePattern
                                                ? collection.routePattern.replace('{slug}', record.slug)
                                                : record.slug}
                                        </p>
                                    </TableCell>
                                    <TableCell className="hidden sm:table-cell">
                                        <PageStatus page={record} />
                                    </TableCell>
                                    <TableCell className="hidden whitespace-nowrap text-muted-foreground md:table-cell">
                                        {formatDate(record.updated_at)}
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

RecordsIndex.layout = (page: ReactNode) => <AdminLayout>{page}</AdminLayout>;
