import { expect, test } from 'vite-plus/test';

import { bindOptions, repeatAround } from './bindings';

const fields = [
    { handle: 'role', label: 'Job title', type: 'text' },
    { handle: 'tags', label: 'Tags', type: 'select', multiple: true, options: [] },
    { handle: 'photo', label: 'Photo', type: 'media' },
    { handle: 'contact', label: 'Contact', type: 'group', fields: [{ handle: 'email', label: 'Email', type: 'text' }] },
];

test('offers the record values a prop can show', () => {
    expect(bindOptions(fields, 'text')).toEqual([
        { path: 'record.title', label: 'Title' },
        { path: 'record.slug', label: 'Address' },
        { path: 'record.url', label: 'Link' },
        { path: 'record.role', label: 'Job title' },
        { path: 'record.contact.email', label: 'Contact › Email' },
    ]);
    expect(bindOptions(fields, 'media')).toEqual([{ path: 'record.photo', label: 'Photo' }]);
    expect(bindOptions(fields, 'boolean')).toEqual([]);
});

test('finds the repeat a block sits in', () => {
    const blocks = [
        {
            id: 'people',
            type: 'repeat',
            children: [{ id: 'card', type: 'stack', children: [{ id: 'name', type: 'heading' }] }],
        },
        { id: 'intro', type: 'heading' },
    ];

    expect(repeatAround(blocks, 'name')?.id).toBe('people');
    expect(repeatAround(blocks, 'people')).toBeNull();
    expect(repeatAround(blocks, 'intro')).toBeNull();
});
