import { Head, Link, router } from '@inertiajs/react';
import { Trash2 } from 'lucide-react';
import { type ReactNode, useState } from 'react';

import { CollectionForm, type CollectionValues } from '@/collections/collection-form';
import { pagesHandle, recordsUrl } from '@/collections/schema';
import type { RelationTarget } from '@/collections/schema-builder';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import AdminLayout from '@/layouts/admin-layout';

type Props = {
    collection: CollectionValues & { source: 'core' | 'app' | 'package' };
    collections: RelationTarget[];
    records: number;
    can: { delete: boolean };
};

export default function EditCollection({ collection, collections, records, can }: Props) {
    const [removing, setRemoving] = useState(false);
    const url = `/admin/collections/${collection.handle}`;
    const pages = collection.handle === pagesHandle;
    const noun = (count: number) => (pages ? 'page' : 'record') + (count === 1 ? '' : 's');

    return (
        <>
            <Head title={`${collection.name} fields`} />
            <CollectionForm
                key={collection.handle}
                initial={collection}
                editableHandle={false}
                collections={collections}
                action={{ method: 'put', url }}
                header={({ processing, isDirty }) => (
                    <PageHeader
                        title={collection.name}
                        description={
                            records > 0
                                ? `Changing fields doesn't rewrite the ${records} existing ${noun(records)}: each one picks up the new fields when it's next edited.`
                                : `The fields each ${noun(1)} in this collection has.`
                        }
                        back={{ href: '/admin/collections', label: 'Collections' }}
                        actions={
                            <>
                                {can.delete && (
                                    <ConfirmDialog
                                        trigger={
                                            <Button variant="ghost" aria-label={`Remove ${collection.name}`}>
                                                <Trash2 />
                                            </Button>
                                        }
                                        title={`Remove ${collection.name}?`}
                                        description="The collection and its fields will be removed. This can't be undone."
                                        confirmLabel="Remove collection"
                                        destructive
                                        processing={removing}
                                        onConfirm={() =>
                                            router.delete(url, {
                                                onStart: () => setRemoving(true),
                                                onFinish: () => setRemoving(false),
                                            })
                                        }
                                    />
                                )}
                                <Button asChild variant="outline">
                                    <Link href={recordsUrl(collection.handle)}>View {noun(2)}</Link>
                                </Button>
                                <Button type="submit" disabled={processing || !isDirty}>
                                    {processing ? 'Saving…' : 'Save fields'}
                                </Button>
                            </>
                        }
                    />
                )}
            />
        </>
    );
}

EditCollection.layout = (page: ReactNode) => <AdminLayout>{page}</AdminLayout>;
