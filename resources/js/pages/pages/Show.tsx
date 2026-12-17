import { Head, Link } from '@inertiajs/react';
import { Bot, ChevronRight, PenLine } from 'lucide-react';
import { type ReactNode, useMemo } from 'react';

import { PageHeader } from '@/components/page-header';
import { PageStatus } from '@/components/page-status';
import { Alert } from '@/components/ui/alert';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import AdminLayout from '@/layouts/admin-layout';
import { formatDate, formatDateTime } from '@/lib/utils';
import type { Editor } from '@/locking/heartbeat';
import { useEditors } from '@/locking/use-edit-lock';
import type { HistoryEntry, PageDocument } from '@/types';

type Props = {
    page: PageDocument;
    history: HistoryEntry[];
    workingCopy: { editor: string | null; updatedAt: string } | null;
    /** Who has the page open in the editor, if anyone. */
    editor: Editor | null;
    can: { update: boolean };
};

export default function ShowPage({ page, history, workingCopy, editor: initialEditor, can }: Props) {
    const editors = useEditors(
        useMemo(() => (initialEditor ? { [page.id]: initialEditor } : {}), [page.id, initialEditor]),
        [page.id],
    );
    const editor = editors[page.id];
    return (
        <>
            <Head title={page.title} />
            <PageHeader
                title={page.title}
                description={<span className="font-mono">/{page.slug}</span>}
                back={{ href: '/admin/pages', label: 'Pages' }}
                actions={
                    can.update && (
                        <Button asChild>
                            <Link href={`/admin/pages/${page.id}/edit`}>
                                <PenLine />
                                Edit page
                            </Link>
                        </Button>
                    )
                }
            />

            {editor ? (
                <Alert className="mb-6">
                    {editor.name} is editing this page right now
                    {workingCopy && <>, last autosaved {formatDateTime(workingCopy.updatedAt)}</>}.
                </Alert>
            ) : (
                workingCopy && (
                    <Alert className="mb-6">
                        {workingCopy.editor ?? 'Someone'} has unsaved changes to this page, last autosaved{' '}
                        {formatDateTime(workingCopy.updatedAt)}.
                    </Alert>
                )
            )}

            <div className="grid items-start gap-6 lg:grid-cols-3">
                <Card className="overflow-hidden lg:col-span-2">
                    <CardHeader className="border-b">
                        <CardTitle>History</CardTitle>
                        <CardDescription>
                            Every saved version of this page. Nothing is ever overwritten, so you can always look back.
                        </CardDescription>
                    </CardHeader>
                    <ol className="divide-y">
                        {history.map((entry) => (
                            <li key={entry.id}>
                                <HistoryRow page={page} entry={entry} current={entry.id === page.draft_revision_id} />
                            </li>
                        ))}
                    </ol>
                </Card>

                <Card>
                    <CardHeader className="border-b">
                        <CardTitle>Details</CardTitle>
                    </CardHeader>
                    <dl className="grid gap-4 px-6 py-5 text-sm">
                        <Detail label="Status">
                            <PageStatus page={page} />
                        </Detail>
                        <Detail label="Address">
                            <span className="font-mono">/{page.slug}</span>
                        </Detail>
                        <Detail label="Versions">{history.length}</Detail>
                        <Detail label="Created">{formatDate(page.created_at)}</Detail>
                        <Detail label="Last updated">{formatDate(page.updated_at)}</Detail>
                    </dl>
                </Card>
            </div>
        </>
    );
}

function HistoryRow({ page, entry, current }: { page: PageDocument; entry: HistoryEntry; current: boolean }) {
    return (
        <Link
            href={`/admin/pages/${page.id}/revisions/${entry.id}`}
            className="flex items-center gap-4 px-6 py-4 transition-colors hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-none"
        >
            {entry.authorType === 'agent' ? (
                <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
                    <Bot className="size-4" />
                </span>
            ) : (
                <Avatar name={entry.authorName ?? '?'} />
            )}
            <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 text-sm font-medium">
                    <span className="truncate">{entry.message ?? 'Saved changes'}</span>
                    {current && <Badge tone="primary">Current</Badge>}
                </p>
                <p className="truncate text-[13px] text-muted-foreground">
                    Version {entry.number} · {entry.authorName ?? 'An AI agent'} · {formatDateTime(entry.createdAt)}
                </p>
            </div>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
        </Link>
    );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="flex items-center justify-between gap-4">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="min-w-0 truncate text-right font-medium">{children}</dd>
        </div>
    );
}

ShowPage.layout = (page: ReactNode) => <AdminLayout>{page}</AdminLayout>;
