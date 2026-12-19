import { Head, router } from '@inertiajs/react';
import { Images, Search, Upload } from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';

import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import { SegmentedControl } from '@/components/ui/segmented-control';
import AdminLayout from '@/layouts/admin-layout';
import { cn } from '@/lib/utils';
import { DropZone } from '@/media/drop-zone';
import { type LibraryItem, MediaDetails } from '@/media/media-details';
import { MediaThumbnail } from '@/media/media-thumbnail';
import { acceptedTypes, type MediaKind, type Paginated } from '@/media/types';
import { UploadList } from '@/media/upload-list';
import { useUploads } from '@/media/uploads';

type Props = {
    media: Paginated<LibraryItem>;
    filters: { q: string | null; kind: MediaKind | null };
    can: { upload: boolean };
};

const kinds: { value: MediaKind; label: string }[] = [
    { value: 'image', label: 'Images' },
    { value: 'video', label: 'Videos' },
    { value: 'font', label: 'Fonts' },
    { value: 'document', label: 'Documents' },
];

export default function MediaIndex({ media, filters, can }: Props) {
    const [selectedId, setSelectedId] = useState<number | null>(media.data[0]?.id ?? null);
    const [query, setQuery] = useState(filters.q ?? '');
    const picker = useRef<HTMLInputElement>(null);
    const { uploads, upload, dismiss } = useUploads((uploaded) =>
        router.reload({ only: ['media'], onSuccess: () => setSelectedId(uploaded.id) }),
    );
    const selected = media.data.find((item) => item.id === selectedId) ?? null;

    const search = (changes: Partial<Props['filters']>) =>
        router.get(
            '/admin/media',
            { q: filters.q || undefined, kind: filters.kind || undefined, ...changes },
            { preserveState: true, preserveScroll: true, replace: true },
        );

    // Search as people type, once they pause...
    useEffect(() => {
        if (query === (filters.q ?? '')) {
            return;
        }
        const timer = setTimeout(() => search({ q: query || undefined }), 300);
        return () => clearTimeout(timer);
    });

    const filtered = Boolean(filters.q || filters.kind);

    return (
        <>
            <Head title="Media" />
            <PageHeader
                title="Media"
                description="Images, videos and documents for pages and records."
                actions={
                    can.upload && (
                        <Button onClick={() => picker.current?.click()}>
                            <Upload />
                            Upload
                        </Button>
                    )
                }
            />
            <input
                ref={picker}
                type="file"
                multiple
                accept={acceptedTypes}
                className="hidden"
                onChange={(event) => {
                    upload([...(event.target.files ?? [])]);
                    event.target.value = '';
                }}
            />

            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="relative sm:w-72">
                    <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                        type="search"
                        value={query}
                        placeholder="Search by name or alt text"
                        aria-label="Search media"
                        className="pl-9"
                        onChange={(event) => setQuery(event.target.value)}
                    />
                </div>
                <SegmentedControl
                    label="Kind of file"
                    value={filters.kind ?? ''}
                    options={kinds}
                    deselectable
                    onValueChange={(kind) => search({ kind: kind || undefined })}
                />
                <p className="text-[13px] text-muted-foreground sm:ml-auto">
                    {media.total === 1 ? '1 file' : `${media.total} files`}
                </p>
            </div>

            <div
                className={cn('grid items-start gap-6', media.data.length > 0 && 'lg:grid-cols-[minmax(0,1fr)_22rem]')}
            >
                <div className="grid gap-4">
                    <UploadList uploads={uploads} onDismiss={dismiss} />
                    <DropZone disabled={!can.upload} onFiles={upload} className="min-h-64">
                        {media.data.length === 0 ? (
                            <Card>
                                <EmptyState
                                    icon={Images}
                                    title={filtered ? 'Nothing matches' : 'No files yet'}
                                    description={
                                        filtered
                                            ? 'Try another search, or show every kind of file.'
                                            : can.upload
                                              ? 'Drag images, videos or PDFs here, or upload them from your computer.'
                                              : 'Files uploaded by your team will appear here.'
                                    }
                                    action={
                                        !filtered &&
                                        can.upload && (
                                            <Button variant="outline" onClick={() => picker.current?.click()}>
                                                <Upload />
                                                Upload files
                                            </Button>
                                        )
                                    }
                                />
                            </Card>
                        ) : (
                            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
                                {media.data.map((item) => (
                                    <li key={item.id}>
                                        <button
                                            type="button"
                                            onClick={() => setSelectedId(item.id)}
                                            aria-pressed={item.id === selectedId}
                                            className={cn(
                                                'group block w-full cursor-pointer overflow-hidden rounded-xl border bg-surface text-left shadow-xs transition',
                                                'focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                                                item.id === selectedId
                                                    ? 'border-primary ring-2 ring-primary/30'
                                                    : 'hover:border-ring/50',
                                            )}
                                        >
                                            <div className="aspect-square overflow-hidden">
                                                <MediaThumbnail
                                                    item={item}
                                                    className="transition group-hover:scale-[1.02]"
                                                />
                                            </div>
                                            <p className="truncate border-t px-2.5 py-2 text-[13px] font-medium">
                                                {item.filename}
                                            </p>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </DropZone>
                    <Pagination links={media.links} />
                </div>

                <aside className="lg:sticky lg:top-6">
                    {selected ? (
                        <MediaDetails key={selected.id} item={selected} editable={can.upload} />
                    ) : (
                        media.data.length > 0 && (
                            <Card className="p-6 text-center text-sm text-muted-foreground">
                                Choose a file to see its details.
                            </Card>
                        )
                    )}
                </aside>
            </div>
        </>
    );
}

MediaIndex.layout = (page: ReactNode) => <AdminLayout>{page}</AdminLayout>;
