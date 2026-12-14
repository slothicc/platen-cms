import { Head, Link, useForm } from '@inertiajs/react';
import { LayoutList, Settings2 } from 'lucide-react';
import { type ReactNode, useMemo } from 'react';

import { knownValues, recordFields } from '@/collections/record-fields';
import type { CollectionSchema } from '@/collections/schema';
import { PageHeader } from '@/components/page-header';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { RelationOptionsProvider, type RelationOptions } from '@/editor/form-controls';
import { LinkTargetsProvider } from '@/editor/link-picker';
import type { LinkablePage } from '@/editor/links';
import { PropsForm } from '@/editor/props-form';
import AdminLayout from '@/layouts/admin-layout';
import { formatDateTime } from '@/lib/utils';
import type { CollectionSummary, HistoryEntry, SharedProps } from '@/types';
import { usePage } from '@inertiajs/react';

type Props = {
    collection: CollectionSummary & { schema: CollectionSchema };
    record: { id: string; title: string; slug: string };
    draft: { id: number; number: number; fields: Record<string, unknown>; createdAt: string };
    relations: RelationOptions;
    pages: LinkablePage[];
    history: HistoryEntry[];
};

export default function EditRecord(props: Props) {
    // A saved version moves the draft on: start the form again from it...
    return <RecordForm key={props.draft.id} {...props} />;
}

function RecordForm({ collection, record, draft, relations, pages, history }: Props) {
    const { auth } = usePage<SharedProps>().props;
    const base = `/admin/collections/${collection.handle}/records`;
    const fields = useMemo(() => recordFields(collection.schema.fields), [collection.schema.fields]);
    const form = useForm({ title: record.title, slug: record.slug, fields: draft.fields as object });
    const errors = form.errors as Record<string, string>;
    const fieldErrors = Object.fromEntries(
        Object.entries(errors)
            .filter(([key]) => key.startsWith('content.fields.'))
            .map(([key, message]) => [key.slice('content.fields.'.length), message]),
    );
    const prefix = collection.routePattern?.split('{slug}')[0];

    form.transform((data) => ({
        base_revision_id: draft.id,
        title: data.title,
        slug: data.slug,
        fields: knownValues(collection.schema.fields, data.fields as Record<string, unknown>),
    }));

    const save = () => form.put(`${base}/${record.id}`, { preserveScroll: true });

    return (
        <form
            onSubmit={(event) => {
                event.preventDefault();
                save();
            }}
        >
            <Head title={record.title} />
            <PageHeader
                title={record.title}
                description={`Version ${draft.number}, saved ${formatDateTime(draft.createdAt)}`}
                back={{ href: base, label: collection.name }}
                actions={
                    <Button type="submit" disabled={form.processing || !form.isDirty}>
                        {form.processing ? 'Saving…' : 'Save'}
                    </Button>
                }
            />

            {errors.content && (
                <Alert tone="error" className="mb-6">
                    {errors.content}
                </Alert>
            )}

            <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
                <Card>
                    <CardHeader>
                        <CardTitle>{collection.singularName}</CardTitle>
                    </CardHeader>
                    <CardContent className="pt-0">
                        {fields.length === 0 ? (
                            <EmptyState
                                icon={LayoutList}
                                title="No fields yet"
                                description={`${collection.name} only have a title and an address so far.`}
                                action={
                                    auth.can.manageCollections && (
                                        <Button asChild variant="outline">
                                            <Link href={`/admin/collections/${collection.handle}/edit`}>
                                                <Settings2 />
                                                Add fields
                                            </Link>
                                        </Button>
                                    )
                                }
                                className="py-8"
                            />
                        ) : (
                            <LinkTargetsProvider value={{ pages, anchors: [] }}>
                                <RelationOptionsProvider value={relations}>
                                    <PropsForm
                                        fields={fields}
                                        values={form.data.fields as Record<string, unknown>}
                                        errors={fieldErrors}
                                        scope={record.id}
                                        onChange={(values) => form.setData('fields', values)}
                                    />
                                </RelationOptionsProvider>
                            </LinkTargetsProvider>
                        )}
                    </CardContent>
                </Card>

                <div className="grid gap-6 lg:sticky lg:top-6">
                    <Card>
                        <CardHeader>
                            <CardTitle>Details</CardTitle>
                        </CardHeader>
                        <CardContent className="grid gap-4 pt-0">
                            <Field label="Title" error={errors.title}>
                                {(control) => (
                                    <Input
                                        {...control}
                                        value={form.data.title}
                                        maxLength={255}
                                        onChange={(event) => form.setData('title', event.target.value)}
                                    />
                                )}
                            </Field>
                            <Field
                                label="Address"
                                error={errors.slug}
                                hint={prefix ? `Published at ${prefix}${form.data.slug || '…'}` : undefined}
                            >
                                {(control) => (
                                    <Input
                                        {...control}
                                        value={form.data.slug}
                                        maxLength={255}
                                        spellCheck={false}
                                        className="font-mono text-[13px]"
                                        onChange={(event) => form.setData('slug', event.target.value)}
                                    />
                                )}
                            </Field>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle>History</CardTitle>
                        </CardHeader>
                        <ol className="grid gap-3 px-6 pb-5 text-[13px]">
                            {history.slice(0, 8).map((entry) => (
                                <li key={entry.id} className="min-w-0">
                                    <p className="truncate">
                                        <span className="font-medium">Version {entry.number}</span>
                                        <span className="text-muted-foreground">
                                            {' · '}
                                            {entry.authorName ??
                                                (entry.authorType === 'agent' ? 'An agent' : 'Someone')}
                                        </span>
                                    </p>
                                    <p className="text-muted-foreground">{formatDateTime(entry.createdAt)}</p>
                                </li>
                            ))}
                        </ol>
                    </Card>
                </div>
            </div>
        </form>
    );
}

EditRecord.layout = (page: ReactNode) => <AdminLayout>{page}</AdminLayout>;
