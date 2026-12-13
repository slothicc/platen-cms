import { Head, Link, usePage } from '@inertiajs/react';

import { Button } from '@/components/ui/button';

type Props = {
    error: {
        status: number;
        message: string;
    };
};

const headlines: Record<number, string> = {
    403: "You don't have access to this page",
    404: "We couldn't find that page",
    419: 'This page has expired',
    429: 'Too many requests',
    500: 'Something went wrong',
    503: 'Back soon',
};

export default function Error({ error }: Props) {
    const signedIn = Boolean(usePage().props.auth?.user);

    return (
        <>
            <Head title={headlines[error.status] ?? 'Error'} />
            <div className="flex min-h-screen flex-col items-center justify-center bg-background px-6 text-center">
                <p className="text-sm font-semibold text-primary tabular-nums">{error.status}</p>
                <h1 className="mt-3 text-2xl font-semibold tracking-tight">{headlines[error.status] ?? 'Error'}</h1>
                <p className="mt-2 max-w-md text-sm text-muted-foreground">{error.message}</p>
                <Button asChild variant="outline" className="mt-8">
                    <Link href={signedIn ? '/admin' : '/'}>{signedIn ? 'Back to dashboard' : 'Go home'}</Link>
                </Button>
            </div>
        </>
    );
}
