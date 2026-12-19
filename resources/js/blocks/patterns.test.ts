import { describe, expect, it } from 'vitest';

import { type BlockNode, prepareBlocks } from './document.ts';
import { defaultTokens } from './tokens.ts';
import { detachPattern, expandPattern, expandPatterns, isParam, type Pattern, withDefaults } from './patterns.ts';

const hero: Pattern = {
    id: 'pattern-1',
    title: 'Hero',
    slug: 'hero',
    content: {
        schema_version: 1,
        parameters: [
            { handle: 'heading', label: 'Heading', type: 'text' },
            { handle: 'image', label: 'Image', type: 'media' },
        ],
        defaults: { heading: 'Welcome' },
        blocks: [
            {
                id: 'root',
                type: 'section',
                props: {},
                children: [
                    { id: 'title', type: 'heading', props: { level: 1, text: { $param: 'heading' } } },
                    { id: 'pic', type: 'media', props: { media_id: { $param: 'image' }, fit: 'cover' } },
                ],
            },
        ],
    },
};

const instance = (id: string, values?: unknown): BlockNode => ({
    id,
    type: 'pattern',
    props: { pattern: 'pattern-1', ...(values !== undefined && { values }) },
});

describe('expandPattern', () => {
    it('fills parameters and namespaces ids under the instance', () => {
        const root = expandPattern(hero, 'hero-a', { heading: 'Hi', image: 7 })!;

        expect(root.id).toBe('hero-a');
        expect(root.children?.map((child) => child.id)).toEqual(['hero-a__title', 'hero-a__pic']);
        expect(root.children?.[0]?.props).toEqual({ level: 1, text: 'Hi' });
        expect(root.children?.[1]?.props).toEqual({ media_id: 7, fit: 'cover' });
    });

    it('uses the default for a parameter with no value, and drops the prop when there is neither', () => {
        const root = expandPattern(hero, 'hero-a', {})!;

        expect(root.children![0]!.props).toMatchObject({ text: 'Welcome' });
        expect(root.children?.[1]?.props).toEqual({ fit: 'cover' });
        expect(withDefaults(hero, undefined)).toEqual({ heading: 'Welcome' });
    });

    it('is nothing for a pattern with no blocks', () => {
        expect(expandPattern({ ...hero, content: { ...hero.content, blocks: [] } }, 'x', {})).toBeNull();
    });

    it('keeps ids within the 64 characters blocks may have', () => {
        const long = 'x'.repeat(60);
        const root = expandPattern(hero, long, {})!;

        expect(root.children?.every((child) => child.id.length <= 64)).toBe(true);
    });
});

describe('expandPatterns', () => {
    it('replaces instances wherever they are, and says who owns what they made', () => {
        const page: BlockNode[] = [
            {
                id: 'top',
                type: 'section',
                children: [instance('p1', { heading: 'One' }), instance('p2', { heading: 'Two' })],
            },
        ];
        const { blocks, owners } = expandPatterns(page, [hero]);

        const [first, second] = blocks[0]!.children!;
        expect(first!.id).toBe('p1');
        expect(first!.type).toBe('section');
        expect((first!.children![0]!.props as { text: string }).text).toBe('One');
        expect((second!.children![0]!.props as { text: string }).text).toBe('Two');
        expect(owners).toEqual({ p1__title: 'p1', p1__pic: 'p1', p2__title: 'p2', p2__pic: 'p2' });
    });

    it('leaves an instance whose pattern is missing, so it can show a placeholder', () => {
        const { blocks, owners } = expandPatterns([instance('p1')], []);

        expect(blocks[0]!.type).toBe('pattern');
        expect(owners).toEqual({});
    });

    it('does not change the page it was given', () => {
        const page = [instance('p1')];
        const before = JSON.stringify(page);
        expandPatterns(page, [hero]);

        expect(JSON.stringify(page)).toBe(before);
    });
});

describe('detachPattern', () => {
    it('makes plain blocks with fresh ids and no parameters left', () => {
        let count = 0;
        const root = detachPattern(hero, { heading: 'Hi' }, (type) => `${type}-${(count += 1)}`)!;
        const ids: string[] = [];
        const visit = (block: BlockNode) => {
            ids.push(block.id);
            expect(JSON.stringify(block.props)).not.toContain('$param');
            block.children?.forEach(visit);
        };
        visit(root);

        expect(ids).toEqual(['section-1', 'heading-2', 'media-3']);
        expect((root.children![0]!.props as { text: string }).text).toBe('Hi');
    });
});

describe('isParam', () => {
    it('recognises a parameter reference', () => {
        expect(isParam({ $param: 'heading' })).toBe(true);
        expect(isParam({ $bind: 'record.title' })).toBe(false);
        expect(isParam('heading')).toBe(false);
        expect(isParam(null)).toBe(false);
    });
});

describe('a pattern as it is edited', () => {
    it('shows each parameter prop with the default, and leaves the prop out when there is none', () => {
        const record = { title: 'Home', slug: 'home', url: '/home', fields: {} };
        const root = hero.content.blocks[0]!;
        const { blocks } = prepareBlocks([root], defaultTokens, { record, params: { heading: 'Welcome' } });
        const [title, picture] = blocks[0]!.children;

        expect(title!.problem).toBeNull();
        expect(title!.props).toMatchObject({ text: 'Welcome' });
        expect(picture!.props).toMatchObject({ fit: 'cover' });
    });
});
