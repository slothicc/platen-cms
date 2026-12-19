import { Link, router, usePage } from '@inertiajs/react';
import {
    Blocks,
    FileText,
    Images,
    LayoutDashboard,
    Library,
    type LucideIcon,
    Menu,
    Palette,
    Users,
    X,
} from 'lucide-react';
import { DynamicIcon, type IconName } from 'lucide-react/dynamic';
import { Dialog } from 'radix-ui';
import { type ReactNode, useEffect, useState } from 'react';

import { defaultTokens, type Tokens } from '@/blocks/tokens';
import { FontFilesProvider, TokensProvider } from '@/blocks/tokens-context';
import { pagesHandle } from '@/collections/schema';
import { AppLogo } from '@/components/app-logo';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { UserMenu } from '@/components/user-menu';
import { cn } from '@/lib/utils';
import type { NavCollection, SharedProps } from '@/types';

type NavItem = {
    label: string;
    href: string;
    icon: LucideIcon;
    /** A Lucide icon chosen at runtime, such as a collection's. */
    iconName?: string | null;
    visible?: (auth: SharedProps['auth']) => boolean;
};

type NavSection = {
    label?: string;
    items: NavItem[];
};

/** The admin's sections. Each collection also gets an entry under Content. */
function navigation(collections: NavCollection[]): NavSection[] {
    const pages = collections.find((collection) => collection.handle === pagesHandle);

    return [
        {
            items: [{ label: 'Dashboard', href: '/admin', icon: LayoutDashboard }],
        },
        {
            label: 'Content',
            items: [
                {
                    label: 'Pages',
                    href: '/admin/pages',
                    icon: FileText,
                    iconName: pages?.icon,
                    visible: (auth) => auth.can.viewPages,
                },
                ...collections
                    .filter((collection) => collection !== pages)
                    .map<NavItem>((collection) => ({
                        label: collection.name,
                        href: `/admin/collections/${collection.handle}/records`,
                        icon: Library,
                        iconName: collection.icon,
                        visible: (auth) => auth.can.viewPages,
                    })),
                { label: 'Media', href: '/admin/media', icon: Images, visible: (auth) => auth.can.viewMedia },
            ],
        },
        {
            label: 'Design',
            items: [
                { label: 'Theme', href: '/admin/theme', icon: Palette, visible: (auth) => auth.can.design },
                { label: 'Patterns', href: '/admin/patterns', icon: Blocks, visible: (auth) => auth.can.design },
            ],
        },
        {
            label: 'Administration',
            items: [
                {
                    label: 'Collections',
                    href: '/admin/collections',
                    icon: Library,
                    visible: (auth) => auth.can.manageCollections,
                },
                { label: 'Users', href: '/admin/users', icon: Users, visible: (auth) => auth.can.manageUsers },
            ],
        },
    ];
}

export default function AdminLayout({ children }: { children: ReactNode }) {
    const [menuOpen, setMenuOpen] = useState(false);
    // Screens that preview or edit blocks send the site's theme, so what they show matches the published site...
    const { siteTheme } = usePage<SharedProps & { siteTheme?: { tokens: Tokens; fontFiles: Record<number, string> } }>()
        .props;

    useEffect(() => router.on('navigate', () => setMenuOpen(false)), []);

    return (
        <TooltipProvider>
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
                    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-10 lg:py-10">
                        <TokensProvider value={siteTheme?.tokens ?? defaultTokens}>
                            <FontFilesProvider value={siteTheme?.fontFiles ?? {}}>{children}</FontFilesProvider>
                        </TokensProvider>
                    </main>
                </div>

                <Toaster />
            </div>
        </TooltipProvider>
    );
}

function Sidebar() {
    const { auth, navCollections } = usePage<SharedProps>().props;
    const { url } = usePage();
    const sections = navigation(navCollections).map((section) => ({
        ...section,
        items: section.items.filter((item) => item.visible?.(auth) ?? true),
    }));
    const path = url.split('?')[0] ?? '';
    // The most specific matching entry is the current one: a collection's records, not Collections itself...
    const active = sections
        .flatMap((section) => section.items.map((item) => item.href))
        .filter((href) => (href === '/admin' ? path === href : path === href || path.startsWith(`${href}/`)))
        .sort((a, b) => b.length - a.length)[0];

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
                {sections.map(({ items, ...section }, index) => {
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
                                        <NavLink item={item} active={item.href === active} />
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

function NavLink({ item, active }: { item: NavItem; active: boolean }) {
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
            {item.iconName ? (
                <DynamicIcon
                    name={item.iconName as IconName}
                    className="size-4.5"
                    fallback={() => <Icon className="size-4.5" />}
                />
            ) : (
                <Icon className="size-4.5" />
            )}
            <span className="truncate">{item.label}</span>
        </Link>
    );
}
