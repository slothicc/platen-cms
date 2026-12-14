import { expect, test } from 'vite-plus/test';

import { type CollectionData, boundHandles, lookup, selectRecords } from './binding.ts';
import { prepareBlocks } from './document.ts';

const team: CollectionData = {
    collection: {
        handle: 'team',
        name: 'Team members',
        singularName: 'Team member',
        fields: [
            { handle: 'role', label: 'Job title', type: 'text' },
            {
                handle: 'contact',
                label: 'Contact',
                type: 'group',
                fields: [{ handle: 'email', label: 'Email', type: 'text' }],
            },
        ],
    },
    records: [
        { id: 'r1', title: 'Grace', slug: 'grace', url: '/team/grace', fields: { role: 'Admiral', teams: ['navy'] } },
        {
            id: 'r2',
            title: 'Ada',
            slug: 'ada',
            url: '/team/ada',
            fields: { role: 'Analyst', contact: { email: 'ada@example.com' } },
        },
        { id: 'r3', title: 'Alan', slug: 'alan', url: null, fields: { teams: ['navy', 'science'] } },
    ],
};

const titles = (records: { title: string }[]) => records.map((record) => record.title);

test('reads record properties, fields and fields inside groups', () => {
    const [, ada] = team.records;
    expect(lookup(ada!, 'record.title')).toBe('Ada');
    expect(lookup(ada!, 'record.role')).toBe('Analyst');
    expect(lookup(ada!, 'record.contact.email')).toBe('ada@example.com');
    expect(lookup(ada!, 'record.missing')).toBeUndefined();
    expect(lookup(team.records[2]!, 'record.url')).toBeUndefined();
});

test('filters, sorts and limits records', () => {
    expect(titles(selectRecords(team.records, { source: 'collection:team', sort: 'title' }))).toEqual([
        'Ada',
        'Alan',
        'Grace',
    ]);
    expect(titles(selectRecords(team.records, { source: 'collection:team', sort: '-title', limit: 2 }))).toEqual([
        'Grace',
        'Alan',
    ]);
    expect(titles(selectRecords(team.records, { source: 'collection:team', filter: { teams: 'navy' } }))).toEqual([
        'Grace',
        'Alan',
    ]);
    // Records without the field go last, whichever the direction...
    expect(titles(selectRecords(team.records, { source: 'collection:team', sort: '-role' }))).toEqual([
        'Ada',
        'Grace',
        'Alan',
    ]);
});

test('finds the collections a tree binds to', () => {
    expect(
        boundHandles([
            {
                id: 'a',
                type: 'section',
                children: [{ id: 'b', type: 'repeat', binding: { source: 'collection:team' } }],
            },
            { id: 'c', type: 'repeat', binding: { source: 'collection:posts' } },
            { id: 'd', type: 'repeat' },
        ]),
    ).toEqual(['posts', 'team']);
});

const repeat = {
    id: 'people',
    type: 'repeat',
    binding: { source: 'collection:team', sort: 'title', limit: 2 },
    children: [
        {
            id: 'card',
            type: 'stack',
            children: [
                { id: 'name', type: 'heading', props: { level: 3, text: { $bind: 'record.title' } } },
                { id: 'role', type: 'heading', props: { level: 4, text: { $bind: 'record.role' } } },
            ],
        },
    ],
};

test('renders a repeat once per record, with bound props read from each record', () => {
    const { blocks, css } = prepareBlocks([repeat], undefined, { team });
    const cards = blocks[0]!.children;

    expect(cards.map((card) => card.key)).toEqual(['r2:card', 'r3:card']);
    expect(cards[0]!.children.map((child) => child.props)).toMatchObject([{ text: 'Ada' }, { text: 'Analyst' }]);
    // Alan has no role, and a heading needs text, so that copy shows what's wrong...
    expect(cards[1]!.children[1]!.problem).toContain('text');
    expect(css.match(/\[data-block="card"\]\{/g)).toHaveLength(1);
});

test('shows a repeat with nothing to show as its template, naming the bound fields', () => {
    const { blocks } = prepareBlocks([repeat], undefined, { team: { ...team, records: [] } });
    const [card] = blocks[0]!.children;

    expect(card!.key).toBeUndefined();
    expect(card!.children.map((child) => child.props)).toMatchObject([{ text: 'Title' }, { text: 'Job title' }]);
});
