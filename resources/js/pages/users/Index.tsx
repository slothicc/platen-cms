import { Head, Link, usePage } from '@inertiajs/react';
import { Pencil, UserPlus } from 'lucide-react';
import type { ReactNode } from 'react';

import { PageHeader } from '@/components/page-header';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Table, TableCell, TableHead, TableRow } from '@/components/ui/table';
import AdminLayout from '@/layouts/admin-layout';
import { roles } from '@/lib/roles';
import { formatDate } from '@/lib/utils';
import type { Role, User } from '@/types';

export default function UsersIndex({ users }: { users: User[] }) {
    const { auth } = usePage().props;

    return (
        <>
            <Head title="Users" />
            <PageHeader
                title="Users"
                description="Everyone who can sign in to this site, and what they're allowed to do."
                actions={
                    <Button asChild>
                        <Link href="/admin/users/create">
                            <UserPlus />
                            Invite user
                        </Link>
                    </Button>
                }
            />

            <Card className="overflow-hidden">
                <Table>
                    <thead>
                        <tr>
                            <TableHead>Name</TableHead>
                            <TableHead className="hidden sm:table-cell">Role</TableHead>
                            <TableHead className="hidden md:table-cell">Joined</TableHead>
                            <TableHead className="w-0">
                                <span className="sr-only">Actions</span>
                            </TableHead>
                        </tr>
                    </thead>
                    <tbody>
                        {users.map((user) => (
                            <TableRow key={user.id}>
                                <TableCell className="w-full max-w-0">
                                    <div className="flex items-center gap-3">
                                        <Avatar name={user.name} />
                                        <div className="min-w-0">
                                            <p className="flex items-center gap-2 font-medium">
                                                <span className="truncate">{user.name}</span>
                                                {user.id === auth.user?.id && <Badge tone="primary">You</Badge>}
                                            </p>
                                            <p className="truncate text-[13px] text-muted-foreground">{user.email}</p>
                                            <RoleBadge role={user.role} className="mt-1.5 sm:hidden" />
                                        </div>
                                    </div>
                                </TableCell>
                                <TableCell className="hidden sm:table-cell">
                                    <RoleBadge role={user.role} />
                                </TableCell>
                                <TableCell className="hidden text-muted-foreground md:table-cell">
                                    {formatDate(user.created_at)}
                                </TableCell>
                                <TableCell>
                                    <Button asChild variant="ghost" size="sm">
                                        <Link href={`/admin/users/${user.id}/edit`} aria-label={`Edit ${user.name}`}>
                                            <Pencil />
                                            <span className="hidden sm:inline">Edit</span>
                                        </Link>
                                    </Button>
                                </TableCell>
                            </TableRow>
                        ))}
                    </tbody>
                </Table>
            </Card>
        </>
    );
}

function RoleBadge({ role, className }: { role: Role; className?: string }) {
    return (
        <Badge tone={role === 'admin' ? 'primary' : 'neutral'} className={className}>
            {roles[role].label}
        </Badge>
    );
}

UsersIndex.layout = (page: ReactNode) => <AdminLayout>{page}</AdminLayout>;
