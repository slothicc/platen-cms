import { Form, Head, Link } from '@inertiajs/react';
import { type ReactNode, useState } from 'react';

import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import AdminLayout from '@/layouts/admin-layout';
import { slugify } from '@/lib/utils';

export default function CreatePattern() {
    const [title, setTitle] = useState('');
    const [slug, setSlug] = useState('');
    const [slugEdited, setSlugEdited] = useState(false);

    return (
        <>
            <Head title="New pattern" />
            <PageHeader
                title="New pattern"
                description="A pattern is a saved arrangement of blocks with parameters, to use again on any page."
                back={{ href: '/admin/patterns', label: 'Patterns' }}
            />

            <Form action="/admin/patterns" method="post" className="max-w-3xl">
                {({ errors, processing }) => (
                    <Card>
                        <CardContent className="grid gap-5 sm:grid-cols-2">
                            <Field label="Name" error={errors.title}>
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
                                label="Handle"
                                error={errors.slug}
                                hint="Lowercase letters, numbers and dashes. It names the pattern for developers and AI agents."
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
                                <Link href="/admin/patterns">Cancel</Link>
                            </Button>
                            <Button type="submit" disabled={processing}>
                                {processing ? 'Creating…' : 'Create pattern'}
                            </Button>
                        </CardFooter>
                    </Card>
                )}
            </Form>
        </>
    );
}

CreatePattern.layout = (page: ReactNode) => <AdminLayout>{page}</AdminLayout>;
