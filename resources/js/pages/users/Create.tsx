import { Form, Head, Link } from '@inertiajs/react';
import type { ReactNode } from 'react';

import { PageHeader } from '@/components/page-header';
import { RolePicker } from '@/components/role-picker';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import AdminLayout from '@/layouts/admin-layout';

export default function CreateUser() {
    return (
        <>
            <Head title="Invite user" />
            <PageHeader
                title="Invite user"
                description="They'll get an email with a link to choose their password."
                back={{ href: '/admin/users', label: 'Users' }}
            />

            <Form action="/admin/users" method="post" className="max-w-3xl">
                {({ errors, processing }) => (
                    <Card>
                        <CardContent className="grid gap-6">
                            <div className="grid gap-5 sm:grid-cols-2">
                                <Field label="Full name" error={errors.name}>
                                    {(control) => (
                                        <Input {...control} name="name" autoComplete="off" autoFocus required />
                                    )}
                                </Field>
                                <Field label="Email address" error={errors.email}>
                                    {(control) => (
                                        <Input {...control} type="email" name="email" autoComplete="off" required />
                                    )}
                                </Field>
                            </div>
                            <RolePicker name="role" defaultValue="author" error={errors.role} />
                        </CardContent>
                        <CardFooter>
                            <Button asChild variant="ghost">
                                <Link href="/admin/users">Cancel</Link>
                            </Button>
                            <Button type="submit" disabled={processing}>
                                {processing ? 'Sending invite…' : 'Send invite'}
                            </Button>
                        </CardFooter>
                    </Card>
                )}
            </Form>
        </>
    );
}

CreateUser.layout = (page: ReactNode) => <AdminLayout>{page}</AdminLayout>;
