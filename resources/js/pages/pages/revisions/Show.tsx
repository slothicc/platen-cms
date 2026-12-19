import { Head } from '@inertiajs/react';
import { History, LayoutTemplate } from 'lucide-react';
import { type ReactNode, useMemo, useState } from 'react';

import { pageRecord } from '@/blocks/binding';
import type { Pattern } from '@/blocks/patterns';
import { PatternsProvider } from '@/blocks/patterns-context';
import type { ThemeOverrides } from '@/blocks/tokens';
import type { SchemaField } from '@/collections/schema';
import { BlockPreview, type PreviewWidth, PreviewWidthPicker } from '@/components/block-preview';
import { PageHeader } from '@/components/page-header';
import { Badge } from '@/components/ui/badge';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { CodeBlock } from '@/components/ui/code-block';
import { EmptyState } from '@/components/ui/empty-state';
import AdminLayout from '@/layouts/admin-layout';
import { formatDateTime } from '@/lib/utils';
import type { PageDocument, PatchOperation, Revision } from '@/types';

type Props = {
    page: PageDocument;
    revision: Revision;
    author: string | null;
    changes: PatchOperation[] | null;
    fields: SchemaField[];
    patterns: Pattern[];
};

const operations: Record<
    PatchOperation['op'],
    { label: string; tone: 'success' | 'destructive' | 'primary' | 'neutral' }
> = {
    add: { label: 'Added', tone: 'success' },
    remove: { label: 'Removed', tone: 'destructive' },
    replace: { label: 'Changed', tone: 'primary' },
    move: { label: 'Moved', tone: 'neutral' },
    copy: { label: 'Copied', tone: 'neutral' },
    test: { label: 'Checked', tone: 'neutral' },
};

/** Turns a JSON Pointer such as `/blocks/0/props/text` into `blocks[0].props.text`. */
function readablePath(pointer: string) {
    if (pointer === '') {
        return 'The whole page';
    }

    return pointer
        .slice(1)
        .split('/')
        .map((segment) => segment.replaceAll('~1', '/').replaceAll('~0', '~'))
        .reduce(
            (path, segment) => (/^\d+$/.test(segment) ? `${path}[${segment}]` : path ? `${path}.${segment}` : segment),
            '',
        );
}

export default function ShowRevision({ page, revision, author, changes, fields, patterns }: Props) {
    const [width, setWidth] = useState<PreviewWidth>('desktop');
    const { blocks = [], theme } = (revision.content ?? {}) as { blocks?: unknown[]; theme?: ThemeOverrides };
    const scope = useMemo(
        () => ({ record: pageRecord(page, revision.content), fields }),
        [page, revision.content, fields],
    );

    return (
        <PatternsProvider value={patterns}>
            <Head title={`Version ${revision.number} · ${page.title}`} />
            <PageHeader
                title={`Version ${revision.number}`}
                description={
                    <>
                        {revision.message ?? 'Saved changes'} · {author ?? 'An AI agent'} ·{' '}
                        {formatDateTime(revision.created_at)}
                    </>
                }
                back={{ href: `/admin/pages/${page.id}`, label: page.title }}
            />

            <div className="grid gap-6">
                <Card className="overflow-hidden">
                    <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b">
                        <div className="grid gap-1">
                            <CardTitle>Preview</CardTitle>
                            <CardDescription>How this version looks with the default theme.</CardDescription>
                        </div>
                        {blocks.length > 0 && <PreviewWidthPicker value={width} onChange={setWidth} />}
                    </CardHeader>
                    {blocks.length > 0 ? (
                        <div className="bg-muted/40 p-4 sm:p-6">
                            <BlockPreview blocks={blocks} width={width} scope={scope} theme={theme} />
                        </div>
                    ) : (
                        <EmptyState
                            icon={LayoutTemplate}
                            title="Nothing on this page yet"
                            description="Blocks added in the page editor will appear here."
                        />
                    )}
                </Card>

                <Card className="overflow-hidden">
                    <CardHeader className="border-b">
                        <CardTitle>Changes</CardTitle>
                        {changes && <CardDescription>Compared with version {revision.number - 1}.</CardDescription>}
                    </CardHeader>
                    {changes === null ? (
                        <EmptyState
                            icon={History}
                            title="The first version"
                            description="This is where the page started, so there's nothing earlier to compare it with."
                        />
                    ) : changes.length === 0 ? (
                        <EmptyState
                            icon={History}
                            title="No changes"
                            description="This version matches the one before it."
                        />
                    ) : (
                        <ul className="divide-y">
                            {changes.map((change, index) => (
                                <li key={index} className="grid gap-2.5 px-6 py-4">
                                    <div className="flex min-w-0 items-center gap-2.5">
                                        <Badge tone={operations[change.op].tone}>{operations[change.op].label}</Badge>
                                        <code className="truncate font-mono text-[13px]">
                                            {readablePath(change.path)}
                                        </code>
                                    </div>
                                    {change.from !== undefined && (
                                        <p className="text-[13px] text-muted-foreground">
                                            From <code className="font-mono">{readablePath(change.from)}</code>
                                        </p>
                                    )}
                                    {change.value !== undefined && (
                                        <CodeBlock className="max-h-64">
                                            {JSON.stringify(change.value, null, 2)}
                                        </CodeBlock>
                                    )}
                                </li>
                            ))}
                        </ul>
                    )}
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle>Content</CardTitle>
                        <CardDescription>The page exactly as it was saved in this version.</CardDescription>
                    </CardHeader>
                    <div className="px-6 pb-6">
                        <CodeBlock className="max-h-[32rem]">{JSON.stringify(revision.content, null, 2)}</CodeBlock>
                    </div>
                </Card>
            </div>
        </PatternsProvider>
    );
}

ShowRevision.layout = (page: ReactNode) => <AdminLayout>{page}</AdminLayout>;
