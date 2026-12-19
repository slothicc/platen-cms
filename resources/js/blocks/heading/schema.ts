import { z } from 'zod';

import { defineBlock } from '../define.ts';

export const props = z.strictObject({
    level: z.int().min(1).max(6).default(2).describe('Outline level. Use one level 1 per page and never skip levels.'),
    text: z.string().trim().min(1).max(300),
});

export type HeadingProps = z.output<typeof props>;

const sizes = { 1: 'h1', 2: 'h2', 3: 'h3' } as Record<number, string>;

export default defineBlock({
    type: 'heading',
    name: 'Heading',
    category: 'element',
    version: 1,
    description:
        'A title for the page or a section. Its size follows its level; override fontSize with a type token ' +
        '(such as token:type.display) for a larger statement heading.',
    props,
    inline: { prop: 'text' },
    starter: { props: { text: 'Heading' } },
    variants: {
        default: { label: 'Default', description: 'Sized by its level.', style: {} },
        display: {
            label: 'Display',
            description: 'A large statement heading, such as the title of a hero. Use it once per page.',
            style: {
                base: {
                    fontSize: 'token:type.display',
                    fontWeight: 700,
                    lineHeight: 1.05,
                    letterSpacing: '-0.03em',
                },
            },
        },
        eyebrow: {
            label: 'Eyebrow',
            description: 'A small, spaced-out label that sits above a heading to name its topic.',
            style: {
                base: {
                    fontFamily: 'token:font.body',
                    fontSize: 'token:type.small',
                    fontWeight: 600,
                    lineHeight: 1.4,
                    letterSpacing: '0.08em',
                    textTransform: 'uppercase',
                    color: 'token:color.primary',
                },
            },
        },
    },
    style: ({ level }) => ({
        base: {
            margin: '0',
            fontFamily: 'token:font.heading',
            fontSize: `token:type.${sizes[level] ?? 'body'}`,
            fontWeight: level <= 3 ? 700 : 600,
            lineHeight: level <= 2 ? 1.1 : 1.25,
            letterSpacing: level <= 2 ? '-0.02em' : 'normal',
            textWrap: 'balance',
        },
    }),
});
