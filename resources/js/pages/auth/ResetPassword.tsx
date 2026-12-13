import { Form, Head, Link } from '@inertiajs/react';
import type { ReactNode } from 'react';

import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import AuthLayout, { AuthCard } from '@/layouts/auth-layout';

type Props = {
    token: string;
    email: string;
    isValid: boolean;
};

export default function ResetPassword({ token, email, isValid }: Props) {
    if (!isValid) {
        return (
            <>
                <Head title="Link expired" />
                <AuthCard title="This link has expired" description="Password links work once and last for an hour.">
                    <Button asChild size="lg" className="w-full">
                        <Link href="/admin/forgot-password">Send me a new link</Link>
                    </Button>
                </AuthCard>
            </>
        );
    }

    return (
        <>
            <Head title="Choose a password" />
            <AuthCard title="Choose a password" description="Use at least eight characters.">
                <Form
                    action="/admin/reset-password"
                    method="post"
                    resetOnError={['password', 'password_confirmation']}
                    className="grid gap-5"
                >
                    {({ errors, processing }) => (
                        <>
                            {errors.email && <Alert tone="error">{errors.email}</Alert>}
                            <input type="hidden" name="token" value={token} />
                            <Field label="Email address">
                                {(control) => (
                                    <Input
                                        {...control}
                                        type="email"
                                        name="email"
                                        value={email}
                                        autoComplete="username"
                                        readOnly
                                    />
                                )}
                            </Field>
                            <Field label="New password" error={errors.password}>
                                {(control) => (
                                    <Input
                                        {...control}
                                        type="password"
                                        name="password"
                                        autoComplete="new-password"
                                        autoFocus
                                        required
                                    />
                                )}
                            </Field>
                            <Field label="Confirm password" error={errors.password_confirmation}>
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
                            <Button type="submit" size="lg" disabled={processing} className="w-full">
                                {processing ? 'Saving…' : 'Save password and sign in'}
                            </Button>
                        </>
                    )}
                </Form>
            </AuthCard>
        </>
    );
}

ResetPassword.layout = (page: ReactNode) => <AuthLayout>{page}</AuthLayout>;
