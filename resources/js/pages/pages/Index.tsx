import { Head, Link } from '@inertiajs/react';
import { ChevronRight, FilePlus, FileText } from 'lucide-react';
import type { ReactNode } from 'react';

import { PageHeader } from '@/components/page-header';
import { PageStatus } from '@/components/page-status';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Table, TableCell, TableHead, TableRow } from '@/components/ui/table';
import AdminLayout from '@/layouts/admin-layout';
import { formatDate } from '@/lib/utils';
import { EditingBadge } from '@/locking/editing-badge';
import type { Editor } from '@/locking/heartbeat';
import { useEditors } from '@/locking/use-edit-lock';
import type { PageDocument } from '@/types';

type Props = {
    pages: PageDocument[];
    /** Who is editing each page right now, by id. */
    editors: Record<string, Editor>;
    can: { create: boolean };
};

export default function PagesIndex({ pages, editors: initialEditors, can }: Props) {
    const editors = useEditors(
        initialEditors,
        pages.map((page) => page.id),
    );
    const newPage = can.create && (
        <Button asChild>
            <Link href="/admin/pages/create">
                <FilePlus />
                New page
            </Link>
        </Button>
    );

    return (
        <>
            <Head title="Pages" />
            <PageHeader
                title="Pages"
                description="Every page on your site, and its history."
                actions={pages.length > 0 && newPage}
            />

            <Card className="overflow-hidden">
                {pages.length === 0 ? (
                    <EmptyState
                        icon={FileText}
                        title="No pages yet"
                        description="Pages you create appear here, with every saved version kept in their history."
                        action={newPage}
                    />
                ) : (
                    <Table>
                        <thead>
                            <tr>
                                <TableHead>Title</TableHead>
                                <TableHead className="hidden sm:table-cell">Status</TableHead>
                                <TableHead className="hidden md:table-cell">Last updated</TableHead>
                                <TableHead className="w-0">
                                    <span className="sr-only">Open</span>
                                </TableHead>
                            </tr>
                        </thead>
                        <tbody>
                            {pages.map((page) => (
                                <TableRow key={page.id} className="relative">
                                    <TableCell className="w-full max-w-0">
                                        <Link
                                            href={`/admin/pages/${page.id}`}
                                            className="block truncate font-medium after:absolute after:inset-0 focus-visible:outline-none"
                                        >
                                            {page.title}
                                        </Link>
                                        <p className="truncate font-mono text-[13px] text-muted-foreground">
                                            /{page.slug}
                                        </p>
                                    </TableCell>
                                    <TableCell className="hidden sm:table-cell">
                                        <div className="flex items-center gap-2">
                                            <PageStatus page={page} />
                                            {editors[page.id] && <EditingBadge editor={editors[page.id]} />}
                                        </div>
                                    </TableCell>
                                    <TableCell className="hidden text-muted-foreground md:table-cell">
                                        {formatDate(page.updated_at)}
                                    </TableCell>
                                    <TableCell>
                                        <ChevronRight className="size-4 text-muted-foreground" />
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

PagesIndex.layout = (page: ReactNode) => <AdminLayout>{page}</AdminLayout>;
