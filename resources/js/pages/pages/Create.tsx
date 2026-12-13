import { Form, Head, Link } from '@inertiajs/react';
import { type ReactNode, useState } from 'react';

import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import AdminLayout from '@/layouts/admin-layout';

function slugify(title: string) {
    return title
        .normalize('NFKD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
}

export default function CreatePage() {
    const [title, setTitle] = useState('');
    const [slug, setSlug] = useState('');
    const [slugEdited, setSlugEdited] = useState(false);

    return (
        <>
            <Head title="New page" />
            <PageHeader
                title="New page"
                description="Give it a title and an address. You can change both later."
                back={{ href: '/admin/pages', label: 'Pages' }}
            />

            <Form action="/admin/pages" method="post" className="max-w-3xl">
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
                                hint="Lowercase letters, numbers and dashes. Use / for a page inside a section."
                            >
                                {(control) => (
                                    <div className="relative">
                                        <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center font-mono text-sm text-muted-foreground">
                                            /
                                        </span>
                                        <Input
                                            {...control}
                                            name="slug"
                                            value={slug}
                                            onChange={(event) => {
                                                setSlug(event.target.value);
                                                setSlugEdited(true);
                                            }}
                                            className="pl-6 font-mono"
                                            autoComplete="off"
                                            spellCheck={false}
                                            required
                                        />
                                    </div>
                                )}
                            </Field>
                        </CardContent>
                        <CardFooter>
                            <Button asChild variant="ghost">
                                <Link href="/admin/pages">Cancel</Link>
                            </Button>
                            <Button type="submit" disabled={processing}>
                                {processing ? 'Creating…' : 'Create page'}
                            </Button>
                        </CardFooter>
                    </Card>
                )}
            </Form>
        </>
    );
}

CreatePage.layout = (page: ReactNode) => <AdminLayout>{page}</AdminLayout>;
