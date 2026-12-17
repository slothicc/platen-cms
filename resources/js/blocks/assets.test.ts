import { expect, test } from 'vite-plus/test';

import { type Asset, mediaIds, sourceSet } from './assets.tsx';
import { prepareBlocks } from './document.ts';

const photo: Asset = {
    url: '/storage/media/photo.jpg',
    kind: 'image',
    width: 2000,
    height: 1000,
    alt: null,
    focalPoint: null,
    variants: [
        { width: 640, height: 320, url: '/storage/media/photo-640.webp' },
        { width: 1024, height: 512, url: '/storage/media/photo-1024.webp' },
    ],
};

test('renderers load the files that media blocks show, wherever they are nested', () => {
    const { blocks } = prepareBlocks([
        { id: 'a', type: 'media', props: { media_id: 7 } },
        {
            id: 'b',
            type: 'section',
            props: {},
            children: [
                { id: 'c', type: 'media', props: { media_id: 3 } },
                { id: 'd', type: 'media', props: { media_id: 7 } },
                { id: 'e', type: 'media', props: {} },
            ],
        },
    ]);

    expect(mediaIds(blocks)).toEqual([3, 7]);
});

test('every size of an image is offered, with the original when no copy is as wide', () => {
    expect(sourceSet(photo)).toBe(
        '/storage/media/photo-640.webp 640w, /storage/media/photo-1024.webp 1024w, /storage/media/photo.jpg 2000w',
    );
    expect(sourceSet({ ...photo, variants: [] })).toBeUndefined();
});
