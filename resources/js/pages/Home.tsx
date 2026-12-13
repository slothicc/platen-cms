import { Head, Link, usePage } from '@inertiajs/react';
import { ArrowRight } from 'lucide-react';

import { AppLogoMark } from '@/components/app-logo';
import { Button } from '@/components/ui/button';

export default function Home() {
    const { auth } = usePage().props;

    return (
        <>
            <Head title="Coming soon" />
            <div className="flex min-h-screen flex-col items-center justify-center bg-background px-6 text-center">
                <AppLogoMark className="size-12" />
                <h1 className="mt-6 text-2xl font-semibold tracking-tight">This site is being prepared</h1>
                <p className="mt-2 max-w-sm text-sm text-muted-foreground">
                    Nothing has been published yet. Check back soon.
                </p>
                <Button asChild variant="outline" className="mt-8">
                    <Link href={auth.user ? '/admin' : '/admin/login'}>
                        {auth.user ? 'Go to dashboard' : 'Sign in to Platen'}
                        <ArrowRight />
                    </Link>
                </Button>
            </div>
        </>
    );
}
