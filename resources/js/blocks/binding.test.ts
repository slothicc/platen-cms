import { expect, test } from 'vite-plus/test';

import { type DataRecord, lookup, pageRecord } from './binding.ts';
import { prepareBlocks } from './document.ts';

const about: DataRecord = pageRecord(
    { title: 'About us', slug: 'about' },
    { fields: { tagline: 'Since 1952', contact: { email: 'hello@example.com' } } },
);

const fields = [
    { handle: 'tagline', label: 'Tagline', type: 'text' },
    { handle: 'subtitle', label: 'Subtitle', type: 'text' },
];

test('a page is the record its bound props read from', () => {
    expect(lookup(about, 'record.title')).toBe('About us');
    expect(lookup(about, 'record.url')).toBe('/about');
    expect(lookup(about, 'record.tagline')).toBe('Since 1952');
    expect(lookup(about, 'record.contact.email')).toBe('hello@example.com');
    expect(lookup(about, 'record.missing')).toBeUndefined();
    expect(pageRecord({ title: 'New', slug: 'new' }, { blocks: [] }).fields).toEqual({});
});

test('bound props show the page values', () => {
    const blocks = [
        { id: 'a', type: 'heading', props: { text: { $bind: 'record.tagline' } } },
        { id: 'b', type: 'heading', props: { text: { $bind: 'record.subtitle' } } },
    ];

    // An empty field shows its name, where its value will go...
    const { blocks: prepared } = prepareBlocks(blocks, undefined, { record: about, fields });
    expect(prepared.map((block) => (block.props as { text: string }).text)).toEqual(['Since 1952', 'Subtitle']);
});
