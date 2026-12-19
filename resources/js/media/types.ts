export type MediaKind = 'image' | 'video' | 'font' | 'document';

/** A media library item, as the server describes it. */
export type MediaItem = {
    id: number;
    url: string;
    filename: string;
    mimeType: string;
    kind: MediaKind;
    size: number;
    width: number | null;
    height: number | null;
    alt: string | null;
    caption: string | null;
    focalPoint: { x: number; y: number } | null;
    variants: { width: number; height: number; url: string }[];
    createdAt: string;
};

export type PaginationLink = { url: string | null; label: string; page?: number; active: boolean };

export type Paginated<Item> = {
    data: Item[];
    current_page: number;
    last_page: number;
    total: number;
    from: number | null;
    to: number | null;
    links: PaginationLink[];
};

/** What the library accepts. The server checks each file's contents, not its name. */
export const acceptedTypes =
    'image/jpeg,image/png,image/gif,image/webp,video/mp4,video/webm,font/woff2,font/woff,.woff2,.woff,application/pdf';
export const fontTypes = 'font/woff2,font/woff,.woff2,.woff';
export const maxUploadBytes = 50 * 1024 * 1024;

export const kindLabels: Record<MediaKind, string> = {
    image: 'Image',
    video: 'Video',
    font: 'Font',
    document: 'Document',
};

export function formatBytes(bytes: number) {
    if (bytes < 1024) {
        return `${bytes} B`;
    }
    const units = ['KB', 'MB', 'GB'];
    let value = bytes / 1024;
    let unit = 0;
    while (value >= 1024 && unit < units.length - 1) {
        value /= 1024;
        unit += 1;
    }

    return `${value.toFixed(value < 10 ? 1 : 0)} ${units[unit]}`;
}

/** The smallest copy of an image at least `width` pixels wide, or the original. */
export function imageSource(item: Pick<MediaItem, 'url' | 'variants'>, width: number) {
    const fits = [...item.variants].sort((a, b) => a.width - b.width).find((variant) => variant.width >= width);

    return fits?.url ?? item.url;
}
