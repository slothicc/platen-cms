import { z } from 'zod';

import { defineBlock, linkHref } from '../define.ts';

const mark = z.discriminatedUnion('type', [
    z.strictObject({ type: z.literal('bold') }),
    z.strictObject({ type: z.literal('italic') }),
    z.strictObject({ type: z.literal('code') }),
    z.strictObject({
        type: z.literal('link'),
        attrs: z.strictObject({ href: linkHref, newTab: z.boolean().optional() }),
    }),
]);

const inline = z.discriminatedUnion('type', [
    z.strictObject({ type: z.literal('text'), text: z.string().min(1).max(10_000), marks: z.array(mark).optional() }),
    z.strictObject({ type: z.literal('hardBreak') }),
]);

const paragraph = z.strictObject({ type: z.literal('paragraph'), content: z.array(inline).optional() });

type ListNode = { type: 'bulletList' | 'orderedList'; content: ListItemNode[] };
type ListItemNode = { type: 'listItem'; content: (z.output<typeof paragraph> | ListNode)[] };

const listItem: z.ZodType<ListItemNode> = z.strictObject({
    type: z.literal('listItem'),
    get content() {
        return z.array(z.union([paragraph, list])).min(1);
    },
});

const list: z.ZodType<ListNode> = z.strictObject({
    type: z.enum(['bulletList', 'orderedList']),
    get content() {
        return z.array(listItem).min(1);
    },
});

/** Rich text as a ProseMirror document: structured nodes and marks, never raw HTML. */
export const richText = z.strictObject({
    type: z.literal('doc'),
    content: z.array(z.union([paragraph, list])),
});

export const props = z.strictObject({
    content: richText.meta({ title: 'Text', widget: 'richtext' }),
});

export type TextProps = z.output<typeof props>;
export type RichTextNode = z.output<typeof richText>['content'][number] | ListItemNode | z.output<typeof inline>;
export type Mark = z.output<typeof mark>;

export default defineBlock({
    type: 'text',
    name: 'Text',
    category: 'element',
    version: 1,
    description:
        'Paragraphs and lists of rich text with bold, italic, code and links, stored as a ProseMirror document ' +
        '({ "type": "doc", "content": [{ "type": "paragraph", "content": [{ "type": "text", "text": "Hello" }] }] }).',
    props,
    inline: { prop: 'content', rich: true },
    starter: {
        props: {
            content: {
                type: 'doc',
                content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Start writing here.' }] }],
            },
        },
    },
    variants: {
        default: { label: 'Default', description: 'Body text at a comfortable reading width.', style: {} },
        lead: {
            label: 'Lead',
            description: 'A larger introduction under a heading, in a softer colour.',
            style: {
                base: {
                    fontSize: 'calc(token:type.body * 1.25)',
                    lineHeight: 1.5,
                    color: 'token:color.muted',
                    maxWidth: '60ch',
                },
            },
        },
        small: {
            label: 'Small',
            description: 'Fine print, captions and notes.',
            style: { base: { fontSize: 'token:type.small', color: 'token:color.muted' } },
        },
    },
    style: () => ({ base: { maxWidth: '68ch' } }),
});
