import { z } from 'zod';

import { defineBlock, linkHref } from '../define.ts';

export const props = z.strictObject({
    label: z.string().trim().min(1).max(80),
    href: linkHref.meta({ title: 'Link', widget: 'link' }),
    newTab: z.boolean().default(false).meta({ title: 'Open in a new tab' }),
});

export type ButtonProps = z.output<typeof props>;

export default defineBlock({
    type: 'button',
    name: 'Button',
    category: 'element',
    version: 1,
    description: 'A call to action that links somewhere. Use the link variant for a quieter, inline-looking link.',
    props,
    accepts: { effects: true },
    inline: { prop: 'label' },
    starter: { props: { label: 'Learn more', href: '/' } },
    variants: {
        primary: {
            label: 'Primary',
            description: 'The main action in a section.',
            style: {
                base: { backgroundColor: 'token:color.primary', color: 'token:color.primary-foreground' },
                hover: { filter: 'brightness(1.08)' },
            },
        },
        secondary: {
            label: 'Secondary',
            description: 'A supporting action next to a primary one.',
            style: {
                base: { border: '1px solid token:color.border', color: 'token:color.text' },
                hover: { backgroundColor: 'token:color.subtle' },
            },
        },
        ghost: {
            label: 'Ghost',
            description: 'A button with no fill, for a quiet action on a busy background.',
            style: {
                base: { color: 'token:color.text' },
                hover: { backgroundColor: 'token:color.subtle' },
            },
        },
        link: {
            label: 'Link',
            description: 'Looks like an inline link, for an action that should not compete with the content.',
            style: {
                base: { paddingInline: '0', color: 'token:color.primary', textDecoration: 'underline' },
                hover: { textDecoration: 'none' },
            },
        },
    },
    style: () => ({
        base: {
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.5em',
            paddingBlock: '0.7em',
            paddingInline: '1.3em',
            borderRadius: 'token:radius.md',
            fontWeight: 600,
            lineHeight: 1.2,
            textDecoration: 'none',
            transition: 'filter token:duration.fast, background-color token:duration.fast',
        },
        'focus-visible': { outline: '2px solid token:color.primary', outlineOffset: '2px' },
    }),
});
