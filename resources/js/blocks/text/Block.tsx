import type { ReactNode } from 'react';

import type { BlockComponentProps } from '../define';
import type { Mark, RichTextNode, TextProps } from './schema';

function withMark(content: ReactNode, mark: Mark): ReactNode {
    switch (mark.type) {
        case 'bold':
            return <strong>{content}</strong>;
        case 'italic':
            return <em>{content}</em>;
        case 'code':
            return <code>{content}</code>;
        case 'link':
            return (
                <a href={mark.attrs.href} {...(mark.attrs.newTab && { target: '_blank', rel: 'noopener noreferrer' })}>
                    {content}
                </a>
            );
    }
}

function render(nodes: RichTextNode[] | undefined): ReactNode {
    return nodes?.map((node, index) => {
        switch (node.type) {
            case 'paragraph':
                return <p key={index}>{render(node.content)}</p>;
            case 'bulletList':
                return <ul key={index}>{render(node.content)}</ul>;
            case 'orderedList':
                return <ol key={index}>{render(node.content)}</ol>;
            case 'listItem':
                return <li key={index}>{render(node.content)}</li>;
            case 'hardBreak':
                return <br key={index} />;
            case 'text':
                return <span key={index}>{(node.marks ?? []).reduceRight<ReactNode>(withMark, node.text)}</span>;
        }
    });
}

export default function Text({ props, attributes }: BlockComponentProps<TextProps>) {
    return <div {...attributes}>{render(props.content.content)}</div>;
}
