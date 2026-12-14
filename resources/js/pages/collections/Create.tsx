import { Head, Link } from '@inertiajs/react';
import type { ReactNode } from 'react';

import { CollectionForm } from '@/collections/collection-form';
import type { RelationTarget } from '@/collections/schema-builder';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import AdminLayout from '@/layouts/admin-layout';

export default function CreateCollection({ collections }: { collections: RelationTarget[] }) {
    return (
        <>
            <Head title="New collection" />
            <CollectionForm
                initial={{
                    name: '',
                    singular_name: '',
                    handle: '',
                    icon: null,
                    route_pattern: null,
                    schema: { fields: [] },
                }}
                editableHandle
                collections={collections}
                action={{ method: 'post', url: '/admin/collections' }}
                header={({ processing }) => (
                    <PageHeader
                        title="New collection"
                        description="Name the content type and choose the fields each of its records has."
                        back={{ href: '/admin/collections', label: 'Collections' }}
                        actions={
                            <>
                                <Button asChild variant="ghost">
                                    <Link href="/admin/collections">Cancel</Link>
                                </Button>
                                <Button type="submit" disabled={processing}>
                                    {processing ? 'Creating…' : 'Create collection'}
                                </Button>
                            </>
                        }
                    />
                )}
            />
        </>
    );
}

CreateCollection.layout = (page: ReactNode) => <AdminLayout>{page}</AdminLayout>;
