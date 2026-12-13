import { Form, Head, Link, usePage } from '@inertiajs/react';
import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';

import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import AuthLayout, { AuthCard } from '@/layouts/auth-layout';

export default function ForgotPassword() {
    const { status } = usePage().props;

    return (
        <>
            <Head title="Reset your password" />
            <AuthCard
                title="Reset your password"
                description="Enter your email and we'll send you a link to choose a new password."
            >
                {status && (
                    <Alert tone="success" className="mb-5">
                        {status}
                    </Alert>
                )}
                <Form action="/admin/forgot-password" method="post" className="grid gap-5">
                    {({ errors, processing }) => (
                        <>
                            <Field label="Email address" error={errors.email}>
                                {(control) => (
                                    <Input
                                        {...control}
                                        type="email"
                                        name="email"
                                        autoComplete="username"
                                        autoFocus
                                        required
                                    />
                                )}
                            </Field>
                            <Button type="submit" size="lg" disabled={processing} className="w-full">
                                {processing ? 'Sending…' : 'Email me a reset link'}
                            </Button>
                        </>
                    )}
                </Form>
            </AuthCard>
            <p className="mt-6 text-center">
                <Link
                    href="/admin/login"
                    className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
                >
                    <ArrowLeft className="size-4" />
                    Back to sign in
                </Link>
            </p>
        </>
    );
}

ForgotPassword.layout = (page: ReactNode) => <AuthLayout>{page}</AuthLayout>;
