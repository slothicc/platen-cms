import { Form, Head, Link, usePage } from '@inertiajs/react';
import type { ReactNode } from 'react';

import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import AuthLayout, { AuthCard } from '@/layouts/auth-layout';

export default function Login() {
    const { status } = usePage().props;

    return (
        <>
            <Head title="Sign in" />
            <AuthCard title="Sign in to Platen" description="Welcome back. Enter your details to continue.">
                {status && (
                    <Alert tone="success" className="mb-5">
                        {status}
                    </Alert>
                )}
                <Form action="/admin/login" method="post" resetOnError={['password']} className="grid gap-5">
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
                            <Field
                                label="Password"
                                error={errors.password}
                                aside={
                                    <Link
                                        href="/admin/forgot-password"
                                        className="text-[13px] font-medium text-primary hover:underline"
                                    >
                                        Forgot password?
                                    </Link>
                                }
                            >
                                {(control) => (
                                    <Input
                                        {...control}
                                        type="password"
                                        name="password"
                                        autoComplete="current-password"
                                        required
                                    />
                                )}
                            </Field>
                            <label className="flex items-center gap-2.5 text-sm text-muted-foreground">
                                <input
                                    type="checkbox"
                                    name="remember"
                                    value="1"
                                    className="size-4 rounded border-input accent-primary"
                                />
                                Keep me signed in
                            </label>
                            <Button type="submit" size="lg" disabled={processing} className="w-full">
                                {processing ? 'Signing in…' : 'Sign in'}
                            </Button>
                        </>
                    )}
                </Form>
            </AuthCard>
        </>
    );
}

Login.layout = (page: ReactNode) => <AuthLayout>{page}</AuthLayout>;
