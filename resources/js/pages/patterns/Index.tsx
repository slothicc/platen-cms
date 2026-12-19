import { Head, Link, router } from '@inertiajs/react';
import { Blocks, ChevronRight, LibraryBig, Plus, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';

import { PageHeader } from '@/components/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Table, TableCell, TableHead, TableRow } from '@/components/ui/table';
import { Tooltip } from '@/components/ui/tooltip';
import AdminLayout from '@/layouts/admin-layout';
import { EditingBadge } from '@/locking/editing-badge';
import type { Editor } from '@/locking/heartbeat';
import { useEditors } from '@/locking/use-edit-lock';

type PatternSummary = {
    id: string;
    title: string;
    slug: string | null;
    description: string | null;
    category: string | null;
    parameters: number;
    usedOn: number;
};

type Props = {
    patterns: PatternSummary[];
    /** Who is editing each pattern right now, by id. */
    editors: Record<string, Editor>;
    /** Starter patterns the site doesn't have yet. */
    missingStarters: number;
};

export default function PatternsIndex({ patterns, editors: initialEditors, missingStarters }: Props) {
    const editors = useEditors(
        initialEditors,
        patterns.map((pattern) => pattern.id),
    );
    const newPattern = (
        <div className="flex flex-wrap items-center justify-center gap-2">
            {missingStarters > 0 && (
                <Button variant="outline" onClick={() => router.post('/admin/patterns/starters')}>
                    <LibraryBig />
                    Add starter patterns
                </Button>
            )}
            <Button asChild>
                <Link href="/admin/patterns/create">
                    <Plus />
                    New pattern
                </Link>
            </Button>
        </div>
    );

    return (
        <>
            <Head title="Patterns" />
            <PageHeader
                title="Patterns"
                description="Arrangements of blocks to use again. A change to a pattern reaches every page that uses it."
                actions={patterns.length > 0 && newPattern}
            />

            <Card className="overflow-hidden">
                {patterns.length === 0 ? (
                    <EmptyState
                        icon={Blocks}
                        title="No patterns yet"
                        description="Build a hero, a pricing table or a call to action once, with parameters for the parts that change, then add it to any page. The starter patterns give you a head start."
                        action={newPattern}
                    />
                ) : (
                    <Table>
                        <thead>
                            <tr>
                                <TableHead>Pattern</TableHead>
                                <TableHead className="hidden sm:table-cell">Category</TableHead>
                                <TableHead className="hidden md:table-cell">Used on</TableHead>
                                <TableHead className="w-0">
                                    <span className="sr-only">Actions</span>
                                </TableHead>
                            </tr>
                        </thead>
                        <tbody>
                            {patterns.map((pattern) => (
                                <TableRow key={pattern.id} className="relative">
                                    <TableCell className="w-full max-w-0">
                                        <div className="flex items-center gap-2">
                                            <Link
                                                href={`/admin/patterns/${pattern.id}/edit`}
                                                className="block truncate font-medium after:absolute after:inset-0 focus-visible:outline-none"
                                            >
                                                {pattern.title}
                                            </Link>
                                            {editors[pattern.id] && <EditingBadge editor={editors[pattern.id]} />}
                                        </div>
                                        <p className="truncate text-[13px] text-muted-foreground">
                                            {pattern.description ??
                                                `${pattern.parameters} ${pattern.parameters === 1 ? 'parameter' : 'parameters'}`}
                                        </p>
                                    </TableCell>
                                    <TableCell className="hidden sm:table-cell">
                                        {pattern.category ? <Badge>{pattern.category}</Badge> : null}
                                    </TableCell>
                                    <TableCell className="hidden text-muted-foreground md:table-cell">
                                        {pattern.usedOn === 0
                                            ? 'Not used'
                                            : `${pattern.usedOn} ${pattern.usedOn === 1 ? 'page' : 'pages'}`}
                                    </TableCell>
                                    <TableCell>
                                        <div className="relative z-10 flex items-center gap-1">
                                            {pattern.usedOn === 0 ? (
                                                <ConfirmDialog
                                                    trigger={
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            aria-label={`Remove ${pattern.title}`}
                                                        >
                                                            <Trash2 />
                                                        </Button>
                                                    }
                                                    title={`Remove ${pattern.title}?`}
                                                    description="The pattern and its history are deleted. Nothing uses it, so no page changes."
                                                    confirmLabel="Remove pattern"
                                                    destructive
                                                    onConfirm={() => router.delete(`/admin/patterns/${pattern.id}`)}
                                                />
                                            ) : (
                                                <Tooltip label="Pages still use this pattern. Detach it from them first.">
                                                    <span className="inline-flex size-9 items-center justify-center text-muted-foreground/50">
                                                        <Trash2 className="size-4" />
                                                    </span>
                                                </Tooltip>
                                            )}
                                            <ChevronRight className="size-4 text-muted-foreground" />
                                        </div>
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

PatternsIndex.layout = (page: ReactNode) => <AdminLayout>{page}</AdminLayout>;
