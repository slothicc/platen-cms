import { Form, Head, router } from '@inertiajs/react';
import { Trash2 } from 'lucide-react';
import { type ReactNode, useState } from 'react';

import { PageHeader } from '@/components/page-header';
import { RolePicker } from '@/components/role-picker';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import AdminLayout from '@/layouts/admin-layout';
import type { User } from '@/types';

type Props = {
    user: User;
    can: { changeRole: boolean; delete: boolean };
};

export default function EditUser({ user, can }: Props) {
    const [removing, setRemoving] = useState(false);

    function remove() {
        router.delete(`/admin/users/${user.id}`, {
            onStart: () => setRemoving(true),
            onFinish: () => setRemoving(false),
        });
    }

    return (
        <>
            <Head title={`Edit ${user.name}`} />
            <PageHeader title={user.name} description={user.email} back={{ href: '/admin/users', label: 'Users' }} />

            <div className="grid max-w-3xl gap-6">
                <Form action={`/admin/users/${user.id}`} method="put">
                    {({ errors, processing }) => (
                        <Card>
                            <CardHeader>
                                <CardTitle>Account</CardTitle>
                                <CardDescription>Their name, sign-in email and role.</CardDescription>
                            </CardHeader>
                            <CardContent className="grid gap-6">
                                <div className="grid gap-5 sm:grid-cols-2">
                                    <Field label="Full name" error={errors.name}>
                                        {(control) => (
                                            <Input {...control} name="name" defaultValue={user.name} required />
                                        )}
                                    </Field>
                                    <Field label="Email address" error={errors.email}>
                                        {(control) => (
                                            <Input
                                                {...control}
                                                type="email"
                                                name="email"
                                                defaultValue={user.email}
                                                required
                                            />
                                        )}
                                    </Field>
                                </div>
                                {!can.changeRole && <input type="hidden" name="role" value={user.role} />}
                                <RolePicker
                                    name="role"
                                    defaultValue={user.role}
                                    disabled={!can.changeRole}
                                    error={errors.role}
                                    hint={can.changeRole ? undefined : "You can't change your own role."}
                                />
                            </CardContent>
                            <CardFooter>
                                <Button type="submit" disabled={processing}>
                                    {processing ? 'Saving…' : 'Save changes'}
                                </Button>
                            </CardFooter>
                        </Card>
                    )}
                </Form>

                {can.delete && (
                    <Card className="border-destructive/30">
                        <CardHeader>
                            <CardTitle>Remove user</CardTitle>
                            <CardDescription>
                                {user.name} will lose access immediately. Content they created stays on the site.
                            </CardDescription>
                        </CardHeader>
                        <CardFooter className="justify-start border-destructive/20 bg-destructive/5">
                            <ConfirmDialog
                                trigger={
                                    <Button variant="destructive">
                                        <Trash2 />
                                        Remove {user.name}
                                    </Button>
                                }
                                title={`Remove ${user.name}?`}
                                description="They'll be signed out and won't be able to sign in again. This can't be undone."
                                confirmLabel="Remove user"
                                destructive
                                processing={removing}
                                onConfirm={remove}
                            />
                        </CardFooter>
                    </Card>
                )}
            </div>
        </>
    );
}

EditUser.layout = (page: ReactNode) => <AdminLayout>{page}</AdminLayout>;
