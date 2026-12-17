import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import { LayoutList, RefreshCw, Settings2 } from 'lucide-react';
import { type ReactNode, type RefObject, useEffect, useMemo, useRef } from 'react';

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
import { type SaveStatus, useAutosave } from '@/editor/use-autosave';
import AdminLayout from '@/layouts/admin-layout';
import { formatDateTime } from '@/lib/utils';
import { HandoverDialog } from '@/locking/handover-dialog';
import type { LockState } from '@/locking/heartbeat';
import { LockBanner } from '@/locking/lock-banner';
import { useHeldLock, useWatchedLock } from '@/locking/use-edit-lock';
import type { CollectionSummary, HistoryEntry, SharedProps } from '@/types';

type Fields = Record<string, unknown>;

type Props = {
    collection: CollectionSummary & { schema: CollectionSchema };
    record: { id: string; title: string; slug: string };
    draft: { id: number; number: number; fields: Fields; createdAt: string };
    workingCopy: { fields: Fields; updatedAt: string; editor: string | null; mine: boolean } | null;
    /** Whether this editor has the record, or who does. */
    lock: LockState;
    relations: RelationOptions;
    pages: LinkablePage[];
    history: HistoryEntry[];
};

export default function EditRecord(props: Props) {
    return props.lock.mine ? <HeldRecord {...props} /> : <WatchedRecord {...props} />;
}

/** The form, for whoever holds the record's lock. It lives above the form so saving a version keeps it. */
function HeldRecord(props: Props) {
    const noun = props.collection.singularName.toLowerCase();
    const lock = useHeldLock(props.record.id, noun);
    const flush = useRef<() => Promise<void>>(async () => {});

    return (
        <>
            {/* A saved version moves the draft on: start the form again from it... */}
            <RecordForm key={props.draft.id} {...props} flushRef={flush} />
            <HandoverDialog
                request={lock.answering}
                noun={noun}
                onChoose={(resolution) => lock.handOver(resolution, () => flush.current())}
                onClose={lock.dismiss}
            />
        </>
    );
}

/** The record as its editor left it, read-only while someone else has it open. */
function WatchedRecord(props: Props) {
    const watched = useWatchedLock(props.record.id, props.lock);

    return (
        <RecordForm
            {...props}
            banner={
                <LockBanner
                    className="mb-6"
                    holder={watched.holder}
                    noun={props.collection.singularName.toLowerCase()}
                    waiting={watched.waiting}
                    asking={watched.asking}
                    onAsk={() => void watched.ask()}
                    onStart={watched.startEditing}
                />
            }
        />
    );
}

function RecordForm({
    collection,
    record,
    draft,
    workingCopy,
    relations,
    pages,
    history,
    flushRef,
    banner,
}: Props & { flushRef?: RefObject<() => Promise<void>>; banner?: ReactNode }) {
    const { auth } = usePage<SharedProps>().props;
    const readOnly = flushRef === undefined;
    const base = `/admin/collections/${collection.handle}/records`;
    const fields = useMemo(() => recordFields(collection.schema.fields), [collection.schema.fields]);
    const form = useForm({
        title: record.title,
        slug: record.slug,
        fields: (workingCopy?.fields ?? draft.fields) as object,
    });
    const autosave = useAutosave(`${base}/${record.id}/working-copy`, draft.id, form.data.fields, true, 'fields');
    const errors = form.errors as Record<string, string>;
    const fieldErrors = Object.fromEntries(
        Object.entries(errors)
            .filter(([key]) => key.startsWith('content.fields.'))
            .map(([key, message]) => [key.slice('content.fields.'.length), message]),
    );
    const prefix = collection.routePattern?.split('{slug}')[0];
    const changed =
        form.data.title !== record.title ||
        form.data.slug !== record.slug ||
        JSON.stringify(form.data.fields) !== JSON.stringify(draft.fields);

    useEffect(() => {
        if (flushRef) {
            flushRef.current = autosave.flush;
        }
    }, [flushRef, autosave.flush]);

    form.transform((data) => ({
        base_revision_id: draft.id,
        title: data.title,
        slug: data.slug,
        fields: knownValues(collection.schema.fields, data.fields as Fields),
    }));

    const save = () => form.put(`${base}/${record.id}`, { preserveScroll: true });
    // Read-only forms never change, so they never autosave...
    const set: typeof form.setData = readOnly ? () => {} : form.setData;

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
                description={
                    readOnly
                        ? `Version ${draft.number}, saved ${formatDateTime(draft.createdAt)}`
                        : `Version ${draft.number} · ${saveState(autosave.status, changed)}`
                }
                back={{ href: base, label: collection.name }}
                actions={
                    !readOnly && (
                        <Button type="submit" disabled={form.processing || !changed || autosave.status === 'conflict'}>
                            {form.processing ? 'Saving…' : 'Save'}
                        </Button>
                    )
                }
            />

            {banner}
            {!readOnly && workingCopy && !workingCopy.mine && (
                <Alert className="mb-6">
                    {workingCopy.editor ?? 'Someone'} was editing this and left unsaved changes,{' '}
                    {formatDateTime(workingCopy.updatedAt)}. You're carrying on from them.
                </Alert>
            )}
            {autosave.status === 'conflict' && (
                <Alert tone="error" className="mb-6">
                    Someone saved a newer version while you were editing. Reload to carry on from it.
                    <Button size="sm" variant="outline" className="ml-3" onClick={() => router.reload()}>
                        <RefreshCw />
                        Reload
                    </Button>
                </Alert>
            )}
            {errors.content && (
                <Alert tone="error" className="mb-6">
                    {errors.content}
                </Alert>
            )}

            <fieldset disabled={readOnly} className="contents">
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
                                            values={form.data.fields as Fields}
                                            errors={fieldErrors}
                                            scope={record.id}
                                            onChange={(values) => set('fields', values)}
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
                                            onChange={(event) => set('title', event.target.value)}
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
                                            onChange={(event) => set('slug', event.target.value)}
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
            </fieldset>
        </form>
    );
}

function saveState(status: SaveStatus, changed: boolean) {
    switch (status) {
        case 'unsaved':
        case 'saving':
            return 'Keeping your changes…';
        case 'error':
            return "Couldn't keep your latest changes";
        case 'conflict':
            return 'A newer version exists';
        case 'saved':
            return changed ? 'Changes kept, not yet saved' : 'Up to date';
    }
}

EditRecord.layout = (page: ReactNode) => <AdminLayout>{page}</AdminLayout>;
