import { usePage } from '@inertiajs/react';
import { Images, LoaderCircle, Search, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { cn } from '@/lib/utils';
import type { SharedProps } from '@/types';

import { DropZone } from './drop-zone';
import { rememberMedia, searchMedia } from './library';
import { MediaThumbnail } from './media-thumbnail';
import { acceptedTypes, fontTypes, type MediaItem, type MediaKind } from './types';
import { UploadList } from './upload-list';
import { useUploads } from './uploads';

const kinds: { value: MediaKind; label: string }[] = [
    { value: 'image', label: 'Images' },
    { value: 'video', label: 'Videos' },
    { value: 'font', label: 'Fonts' },
    { value: 'document', label: 'Documents' },
];

type Results = { items: MediaItem[]; page: number; lastPage: number };

/** Chooses files from the media library, or uploads new ones to choose. */
export function MediaPicker({
    open,
    onOpenChange,
    multiple,
    initial,
    only,
    onChoose,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    multiple: boolean;
    /** Limits the picker to one kind of file, such as fonts. */
    only?: MediaKind;
    /** Ids already chosen, selected when the picker opens. */
    initial: number[];
    onChoose: (ids: number[]) => void;
}) {
    return (
        <Dialog
            open={open}
            onOpenChange={onOpenChange}
            title={only === 'font' ? 'Choose a font file' : multiple ? 'Choose media' : 'Choose a file'}
            description="Pick from the media library, or upload something new."
            className="max-w-4xl"
        >
            {open && <PickerBody multiple={multiple} initial={initial} only={only} onChoose={onChoose} />}
        </Dialog>
    );
}

function PickerBody({
    multiple,
    initial,
    only,
    onChoose,
}: {
    multiple: boolean;
    initial: number[];
    only?: MediaKind;
    onChoose: (ids: number[]) => void;
}) {
    const { auth } = usePage<SharedProps>().props;
    const canUpload = auth.can.uploadMedia;
    const [query, setQuery] = useState('');
    const [kind, setKind] = useState<MediaKind | ''>(only ?? '');
    const [results, setResults] = useState<Results | null>(null);
    const [loading, setLoading] = useState(false);
    const [failed, setFailed] = useState(false);
    const [chosen, setChosen] = useState<number[]>(initial);
    const [uploaded, setUploaded] = useState<MediaItem[]>([]);
    const picker = useRef<HTMLInputElement>(null);
    const request = useRef(0);

    const { uploads, upload, dismiss } = useUploads((item) => {
        rememberMedia([item]);
        setUploaded((current) => [item, ...current]);
        setChosen((current) => (multiple ? [...current, item.id] : [item.id]));
    });

    const fetchPage = (page: number) => {
        const id = ++request.current;
        setLoading(true);
        setFailed(false);
        searchMedia({ q: query.trim(), kind: kind || undefined, page })
            .then((found) => {
                if (id !== request.current) {
                    return;
                }
                setResults((current) => ({
                    items: page === 1 || !current ? found.data : [...current.items, ...found.data],
                    page: found.current_page,
                    lastPage: found.last_page,
                }));
            })
            .catch(() => id === request.current && setFailed(true))
            .finally(() => id === request.current && setLoading(false));
    };

    // Search again as people type, once they pause...
    // biome-ignore lint/correctness/useExhaustiveDependencies: fetchPage reads the query and kind it depends on.
    useEffect(() => {
        const timer = setTimeout(() => fetchPage(1), query ? 300 : 0);
        return () => clearTimeout(timer);
    }, [query, kind]);

    const shown = [
        ...uploaded.filter((item) => !kind || item.kind === kind),
        ...(results?.items ?? []).filter((item) => !uploaded.some((fresh) => fresh.id === item.id)),
    ];
    const everything = new Map([...(results?.items ?? []), ...uploaded].map((item) => [item.id, item]));

    const toggle = (id: number) =>
        setChosen((current) => {
            if (!multiple) {
                return current[0] === id ? [] : [id];
            }
            return current.includes(id) ? current.filter((other) => other !== id) : [...current, id];
        });

    return (
        <div className="grid gap-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="relative sm:w-64">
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
                {!only && (
                    <SegmentedControl
                        label="Kind of file"
                        value={kind}
                        options={kinds}
                        deselectable
                        onValueChange={setKind}
                    />
                )}
                {canUpload && (
                    <Button variant="outline" className="sm:ml-auto" onClick={() => picker.current?.click()}>
                        <Upload />
                        Upload
                    </Button>
                )}
                <input
                    ref={picker}
                    type="file"
                    multiple={multiple}
                    accept={only === 'font' ? fontTypes : acceptedTypes}
                    className="hidden"
                    onChange={(event) => {
                        upload([...(event.target.files ?? [])]);
                        event.target.value = '';
                    }}
                />
            </div>

            <UploadList uploads={uploads} onDismiss={dismiss} />

            <DropZone disabled={!canUpload} onFiles={(files) => upload(multiple ? files : files.slice(0, 1))}>
                {failed ? (
                    <p className="py-10 text-center text-sm text-destructive">
                        The media library couldn't be loaded.{' '}
                        <Button variant="link" onClick={() => fetchPage(1)}>
                            Try again
                        </Button>
                    </p>
                ) : results && shown.length === 0 ? (
                    <EmptyState
                        icon={Images}
                        title={query || kind ? 'Nothing matches' : 'No files yet'}
                        description={
                            query || kind
                                ? 'Try another search, or show every kind of file.'
                                : canUpload
                                  ? 'Drag files here, or upload them from your computer.'
                                  : 'Files uploaded by your team will appear here.'
                        }
                    />
                ) : (
                    <ul className="grid min-h-48 grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-5" aria-busy={loading}>
                        {shown.map((item) => {
                            const selected = chosen.includes(item.id);
                            return (
                                <li key={item.id}>
                                    <button
                                        type="button"
                                        onClick={() => toggle(item.id)}
                                        onDoubleClick={() => !multiple && onChoose([item.id])}
                                        aria-pressed={selected}
                                        title={item.filename}
                                        className={cn(
                                            'relative block w-full cursor-pointer overflow-hidden rounded-lg border bg-surface text-left transition',
                                            'focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                                            selected ? 'border-primary ring-2 ring-primary/40' : 'hover:border-ring/50',
                                        )}
                                    >
                                        <div className="aspect-square overflow-hidden">
                                            <MediaThumbnail item={item} size={200} />
                                        </div>
                                        <p className="truncate border-t px-2 py-1.5 text-[12px]">{item.filename}</p>
                                        {selected && multiple && (
                                            <span className="absolute top-1.5 right-1.5 flex size-5 items-center justify-center rounded-full bg-primary text-[11px] font-semibold text-primary-foreground">
                                                {chosen.indexOf(item.id) + 1}
                                            </span>
                                        )}
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </DropZone>

            {loading && (
                <p className="flex items-center justify-center gap-2 text-[13px] text-muted-foreground">
                    <LoaderCircle className="size-4 animate-spin" />
                    Loading…
                </p>
            )}
            {!loading && results && results.page < results.lastPage && (
                <Button variant="outline" className="justify-self-center" onClick={() => fetchPage(results.page + 1)}>
                    Show more
                </Button>
            )}

            <div className="sticky bottom-0 -mx-6 -mb-6 flex items-center justify-between gap-3 border-t bg-surface px-6 py-4">
                <p className="text-[13px] text-muted-foreground">
                    {multiple
                        ? chosen.length === 1
                            ? '1 file chosen'
                            : `${chosen.length} files chosen`
                        : chosen.length
                          ? (everything.get(chosen[0])?.filename ?? 'A file is chosen')
                          : 'Nothing chosen'}
                </p>
                <Button disabled={chosen.length === 0} onClick={() => onChoose(chosen)}>
                    {multiple ? 'Use these files' : 'Use this file'}
                </Button>
            </div>
        </div>
    );
}
