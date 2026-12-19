import { describe, expect, it } from 'vitest';

import { paramOptions } from './parameters.ts';

const parameters = [
    { handle: 'heading', label: 'Heading', type: 'text' },
    { handle: 'body', label: 'Body', type: 'rich_text' },
    { handle: 'photo', label: 'Photo', type: 'media' },
    { handle: 'draft', label: 'Draft', type: 'text' },
] as const;

describe('paramOptions', () => {
    it('offers the parameters whose values the prop can take', () => {
        expect(paramOptions([...parameters], 'text').map((parameter) => parameter.handle)).toEqual([
            'heading',
            'draft',
        ]);
        expect(paramOptions([...parameters], 'richtext').map((parameter) => parameter.handle)).toEqual(['body']);
        expect(paramOptions([...parameters], 'media').map((parameter) => parameter.handle)).toEqual(['photo']);
    });

    it('offers nothing to props that cannot take a parameter', () => {
        expect(paramOptions([...parameters], 'repeater')).toEqual([]);
    });

    it('skips a parameter that has no handle yet', () => {
        expect(paramOptions([{ handle: '', label: '', type: 'text' }], 'text')).toEqual([]);
    });
});
