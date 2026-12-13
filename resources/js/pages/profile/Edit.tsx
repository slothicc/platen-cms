import { Form, Head, usePage } from '@inertiajs/react';
import type { ReactNode } from 'react';

import { PageHeader } from '@/components/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import AdminLayout from '@/layouts/admin-layout';
import { roles } from '@/lib/roles';

export default function EditProfile() {
    const { auth } = usePage().props;
    const user = auth.user!;

    return (
        <>
            <Head title="Your profile" />
            <PageHeader title="Your profile" description="Manage how you sign in and appear to your team." />

            <div className="grid max-w-3xl gap-6">
                <Form action="/admin/profile" method="put">
                    {({ errors, processing }) => (
                        <Card>
                            <CardHeader>
                                <CardTitle>Personal details</CardTitle>
                                <CardDescription>
                                    Your role is <Badge className="mx-0.5">{roles[user.role].label}</Badge>. Ask an
                                    administrator to change it.
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="grid gap-5 sm:grid-cols-2">
                                <Field label="Full name" error={errors.name}>
                                    {(control) => (
                                        <Input
                                            {...control}
                                            name="name"
                                            defaultValue={user.name}
                                            autoComplete="name"
                                            required
                                        />
                                    )}
                                </Field>
                                <Field label="Email address" error={errors.email}>
                                    {(control) => (
                                        <Input
                                            {...control}
                                            type="email"
                                            name="email"
                                            defaultValue={user.email}
                                            autoComplete="email"
                                            required
                                        />
                                    )}
                                </Field>
                            </CardContent>
                            <CardFooter>
                                <Button type="submit" disabled={processing}>
                                    {processing ? 'Saving…' : 'Save details'}
                                </Button>
                            </CardFooter>
                        </Card>
                    )}
                </Form>

                <Form action="/admin/profile/password" method="put" resetOnSuccess resetOnError>
                    {({ errors, processing }) => (
                        <Card>
                            <CardHeader>
                                <CardTitle>Password</CardTitle>
                                <CardDescription>Changing your password signs you out everywhere else.</CardDescription>
                            </CardHeader>
                            <CardContent className="grid gap-5">
                                <Field
                                    label="Current password"
                                    error={errors.current_password}
                                    className="sm:max-w-[calc(50%-0.625rem)]"
                                >
                                    {(control) => (
                                        <Input
                                            {...control}
                                            type="password"
                                            name="current_password"
                                            autoComplete="current-password"
                                            required
                                        />
                                    )}
                                </Field>
                                <div className="grid gap-5 sm:grid-cols-2">
                                    <Field
                                        label="New password"
                                        error={errors.password}
                                        hint="At least eight characters."
                                    >
                                        {(control) => (
                                            <Input
                                                {...control}
                                                type="password"
                                                name="password"
                                                autoComplete="new-password"
                                                required
                                            />
                                        )}
                                    </Field>
                                    <Field label="Confirm new password" error={errors.password_confirmation}>
                                        {(control) => (
                                            <Input
                                                {...control}
                                                type="password"
                                                name="password_confirmation"
                                                autoComplete="new-password"
                                                required
                                            />
                                        )}
                                    </Field>
                                </div>
                            </CardContent>
                            <CardFooter>
                                <Button type="submit" disabled={processing}>
                                    {processing ? 'Updating…' : 'Update password'}
                                </Button>
                            </CardFooter>
                        </Card>
                    )}
                </Form>
            </div>
        </>
    );
}

EditProfile.layout = (page: ReactNode) => <AdminLayout>{page}</AdminLayout>;
