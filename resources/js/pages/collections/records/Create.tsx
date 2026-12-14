import { Form, Head, Link } from '@inertiajs/react';
import { type ReactNode, useState } from 'react';

import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import AdminLayout from '@/layouts/admin-layout';
import { slugify } from '@/lib/utils';
import type { CollectionSummary } from '@/types';

export default function CreateRecord({ collection }: { collection: CollectionSummary }) {
    const [title, setTitle] = useState('');
    const [slug, setSlug] = useState('');
    const [slugEdited, setSlugEdited] = useState(false);
    const base = `/admin/collections/${collection.handle}/records`;
    const singular = collection.singularName.toLowerCase();
    const prefix = collection.routePattern?.split('{slug}')[0];

    return (
        <>
            <Head title={`New ${singular}`} />
            <PageHeader
                title={`New ${singular}`}
                description="Give it a title and an address. You'll fill in the rest next."
                back={{ href: base, label: collection.name }}
            />

            <Form action={base} method="post" className="max-w-3xl">
                {({ errors, processing }) => (
                    <Card>
                        <CardContent className="grid gap-5 sm:grid-cols-2">
                            <Field label="Title" error={errors.title}>
                                {(control) => (
                                    <Input
                                        {...control}
                                        name="title"
                                        value={title}
                                        onChange={(event) => {
                                            setTitle(event.target.value);
                                            if (!slugEdited) {
                                                setSlug(slugify(event.target.value));
                                            }
                                        }}
                                        autoComplete="off"
                                        autoFocus
                                        required
                                    />
                                )}
                            </Field>
                            <Field
                                label="Address"
                                error={errors.slug}
                                hint={
                                    prefix
                                        ? `Published at ${prefix}${slug || '…'}`
                                        : 'Lowercase letters, numbers and dashes.'
                                }
                            >
                                {(control) => (
                                    <Input
                                        {...control}
                                        name="slug"
                                        value={slug}
                                        onChange={(event) => {
                                            setSlug(event.target.value);
                                            setSlugEdited(true);
                                        }}
                                        className="font-mono"
                                        autoComplete="off"
                                        spellCheck={false}
                                        required
                                    />
                                )}
                            </Field>
                        </CardContent>
                        <CardFooter>
                            <Button asChild variant="ghost">
                                <Link href={base}>Cancel</Link>
                            </Button>
                            <Button type="submit" disabled={processing}>
                                {processing ? 'Creating…' : `Create ${singular}`}
                            </Button>
                        </CardFooter>
                    </Card>
                )}
            </Form>
        </>
    );
}

CreateRecord.layout = (page: ReactNode) => <AdminLayout>{page}</AdminLayout>;
