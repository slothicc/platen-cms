import { expect, test } from 'vite-plus/test';

import { prepareBlocks } from './document.ts';
import { fluidSize } from './tokens.ts';

test('fills in default props and compiles intrinsic, variant and author styles in that order', () => {
    const { blocks, css } = prepareBlocks([
        {
            id: 'cta',
            type: 'button',
            variant: 'secondary',
            props: { label: 'Go', href: '/' },
            style: { base: { color: 'token:color.primary' } },
        },
    ]);

    expect(blocks[0]).toMatchObject({ id: 'cta', problem: null, props: { label: 'Go', href: '/', newTab: false } });
    expect(css).toContain('display:inline-flex');
    expect(css).toContain('border:1px solid var(--color-border)');
    expect(css).toContain('color:var(--color-primary)');
    expect(css).not.toContain('color:var(--color-text)');
});

test('keeps invalid and unknown blocks as placeholders, with their children', () => {
    const { blocks } = prepareBlocks([
        { id: 'h', type: 'heading', props: { level: 9, text: 'Hi' } },
        { id: 'x', type: 'carousel', children: [{ id: 's', type: 'spacer' }] },
        { id: 'bad id!', type: 'spacer' },
        'not a block',
    ]);

    expect(blocks.map((block) => [block.id, block.problem])).toEqual([
        ['h', 'Heading: level too big: expected number to be <=6'],
        ['x', 'Unknown block type “carousel”'],
    ]);
    expect(blocks[1].children[0]).toMatchObject({ id: 's', problem: null });
});

test('type sizes scale fluidly between the two viewports', () => {
    expect(
        fluidSize(0, { fluid: { minViewport: 360, maxViewport: 1440 }, base: [1, 1.125], ratio: [1.2, 1.333] }),
    ).toBe('clamp(1rem, 0.9583rem + 0.1852vw, 1.125rem)');
});
