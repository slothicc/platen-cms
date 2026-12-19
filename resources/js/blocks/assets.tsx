import { createContext, useContext } from 'react';

/** A media library file as blocks see it. Whoever renders blocks provides the files they use. */
export type Asset = {
    url: string;
    kind: 'image' | 'video' | 'font' | 'document';
    width: number | null;
    height: number | null;
    alt: string | null;
    focalPoint: { x: number; y: number } | null;
    variants: { width: number; height: number; url: string }[];
};

const AssetsContext = createContext<ReadonlyMap<number, Asset>>(new Map());

export const AssetsProvider = AssetsContext.Provider;

export function useAsset(id: number | null | undefined) {
    const assets = useContext(AssetsContext);

    return id ? assets.get(id) : undefined;
}

/** Every size of an image for `srcset`, so browsers download the smallest that fills the space. */
export function sourceSet(asset: Asset) {
    if (asset.variants.length === 0) {
        return undefined;
    }

    const sizes = asset.variants.map((variant) => `${variant.url} ${variant.width}w`);
    if (asset.width && !asset.variants.some((variant) => variant.width >= (asset.width ?? 0))) {
        sizes.push(`${asset.url} ${asset.width}w`);
    }

    return sizes.join(', ');
}

/** The media library ids a block tree shows, so its renderer can load those files. */
export function mediaIds(blocks: { type: string; props: unknown; children: unknown[] }[]): number[] {
    const ids = new Set<number>();
    const visit = (block: { type: string; props: unknown; children: unknown[] }) => {
        const id = (block.props as { media_id?: unknown } | null)?.media_id;
        if (block.type === 'media' && typeof id === 'number') {
            ids.add(id);
        }
        block.children.forEach((child) => visit(child as typeof block));
    };
    blocks.forEach(visit);

    return [...ids].sort((a, b) => a - b);
}
