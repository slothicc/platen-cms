import { Head, Link, usePage } from '@inertiajs/react';
import { ArrowRight, Globe, ShieldCheck, Users } from 'lucide-react';
import type { ReactNode } from 'react';

import { PageHeader } from '@/components/page-header';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import AdminLayout from '@/layouts/admin-layout';
import { roles } from '@/lib/roles';
import { formatDate } from '@/lib/utils';
import type { User } from '@/types';

type Props = {
    stats: { teamSize: number; admins: number };
    newestMembers: User[];
};

export default function Dashboard({ stats, newestMembers }: Props) {
    const { auth } = usePage().props;
    const firstName = auth.user?.name.split(' ')[0] ?? 'there';

    return (
        <>
            <Head title="Dashboard" />
            <PageHeader title={`Welcome back, ${firstName}`} description="Here's what's happening with your site." />

            <div className="grid gap-4 sm:grid-cols-3">
                <Stat icon={Users} label="Team members" value={stats.teamSize.toString()} />
                <Stat icon={ShieldCheck} label="Administrators" value={stats.admins.toString()} />
                <Stat icon={Globe} label="Site status" value="Not published" muted />
            </div>

            <Card className="mt-6">
                <CardHeader className="flex flex-row items-start justify-between gap-4">
                    <div className="grid gap-1">
                        <CardTitle>Newest team members</CardTitle>
                        <CardDescription>People who most recently joined this site.</CardDescription>
                    </div>
                    {auth.can.manageUsers && (
                        <Link
                            href="/admin/users"
                            className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-primary hover:underline"
                        >
                            Manage users
                            <ArrowRight className="size-4" />
                        </Link>
                    )}
                </CardHeader>
                <CardContent className="pt-3">
                    <ul className="divide-y">
                        {newestMembers.map((member) => (
                            <li key={member.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                                <Avatar name={member.name} />
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-sm font-medium">{member.name}</p>
                                    <p className="truncate text-[13px] text-muted-foreground">{member.email}</p>
                                </div>
                                <Badge>{roles[member.role].label}</Badge>
                                <span className="hidden w-28 text-right text-[13px] text-muted-foreground sm:block">
                                    {formatDate(member.created_at)}
                                </span>
                            </li>
                        ))}
                    </ul>
                </CardContent>
            </Card>
        </>
    );
}

function Stat({
    icon: Icon,
    label,
    value,
    muted = false,
}: {
    icon: typeof Users;
    label: string;
    value: string;
    muted?: boolean;
}) {
    return (
        <Card className="flex items-center gap-4 p-5">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                <Icon className="size-5" />
            </span>
            <div className="min-w-0">
                <p className="text-[13px] text-muted-foreground">{label}</p>
                <p className={muted ? 'text-base font-medium' : 'text-2xl font-semibold tracking-tight tabular-nums'}>
                    {value}
                </p>
            </div>
        </Card>
    );
}

Dashboard.layout = (page: ReactNode) => <AdminLayout>{page}</AdminLayout>;
