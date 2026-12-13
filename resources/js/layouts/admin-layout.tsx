import { Link, router, usePage } from '@inertiajs/react';
import { FileText, LayoutDashboard, type LucideIcon, Menu, Users, X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { type ReactNode, useEffect, useState } from 'react';

import { AppLogo } from '@/components/app-logo';
import { Toaster } from '@/components/ui/toaster';
import { UserMenu } from '@/components/user-menu';
import { cn } from '@/lib/utils';
import type { SharedProps } from '@/types';

type NavItem = {
    label: string;
    href: string;
    icon: LucideIcon;
    visible?: (auth: SharedProps['auth']) => boolean;
};

type NavSection = {
    label?: string;
    items: NavItem[];
};

const navigation: NavSection[] = [
    {
        items: [{ label: 'Dashboard', href: '/admin', icon: LayoutDashboard }],
    },
    {
        label: 'Content',
        items: [{ label: 'Pages', href: '/admin/pages', icon: FileText, visible: (auth) => auth.can.viewPages }],
    },
    {
        label: 'Administration',
        items: [{ label: 'Users', href: '/admin/users', icon: Users, visible: (auth) => auth.can.manageUsers }],
    },
];

export default function AdminLayout({ children }: { children: ReactNode }) {
    const [menuOpen, setMenuOpen] = useState(false);

    useEffect(() => router.on('navigate', () => setMenuOpen(false)), []);

    return (
        <div className="min-h-screen bg-background">
            <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r bg-sidebar lg:block">
                <Sidebar />
            </aside>

            <Dialog.Root open={menuOpen} onOpenChange={setMenuOpen}>
                <div className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b bg-surface/85 px-4 backdrop-blur lg:hidden">
                    <Dialog.Trigger className="-ml-1 inline-flex size-9 cursor-pointer items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground">
                        <Menu className="size-5" />
                        <span className="sr-only">Open navigation</span>
                    </Dialog.Trigger>
                    <Link href="/admin">
                        <AppLogo />
                    </Link>
                </div>
                <Dialog.Portal>
                    <Dialog.Overlay className="fixed inset-0 z-40 animate-fade-in bg-black/40 lg:hidden" />
                    <Dialog.Content className="fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] animate-sheet-in border-r bg-sidebar shadow-2xl lg:hidden">
                        <Dialog.Title className="sr-only">Navigation</Dialog.Title>
                        <Dialog.Close className="absolute top-4 right-3 inline-flex size-8 cursor-pointer items-center justify-center rounded-lg text-muted-foreground hover:bg-muted">
                            <X className="size-4" />
                            <span className="sr-only">Close navigation</span>
                        </Dialog.Close>
                        <Sidebar />
                    </Dialog.Content>
                </Dialog.Portal>
            </Dialog.Root>

            <div className="lg:pl-64">
                <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-10 lg:py-10">{children}</main>
            </div>

            <Toaster />
        </div>
    );
}

function Sidebar() {
    const { auth } = usePage<SharedProps>().props;

    return (
        <div className="flex h-full flex-col">
            <div className="flex h-16 items-center px-5">
                <Link
                    href="/admin"
                    className="rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                    <AppLogo />
                </Link>
            </div>

            <nav aria-label="Main" className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
                {navigation.map((section, index) => {
                    const items = section.items.filter((item) => item.visible?.(auth) ?? true);

                    if (items.length === 0) {
                        return null;
                    }

                    return (
                        <div key={section.label ?? index}>
                            {section.label && (
                                <p className="mb-1.5 px-3 text-xs font-medium text-muted-foreground">{section.label}</p>
                            )}
                            <ul className="space-y-0.5">
                                {items.map((item) => (
                                    <li key={item.href}>
                                        <NavLink item={item} />
                                    </li>
                                ))}
                            </ul>
                        </div>
                    );
                })}
            </nav>

            {auth.user && (
                <div className="border-t p-3">
                    <UserMenu user={auth.user} />
                </div>
            )}
        </div>
    );
}

function NavLink({ item }: { item: NavItem }) {
    const { url } = usePage();
    const path = url.split('?')[0];
    const active = item.href === '/admin' ? path === '/admin' : path.startsWith(item.href);
    const Icon = item.icon;

    return (
        <Link
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={cn(
                'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                'focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                active
                    ? 'bg-accent text-accent-foreground'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
        >
            <Icon className="size-4.5" />
            {item.label}
        </Link>
    );
}
