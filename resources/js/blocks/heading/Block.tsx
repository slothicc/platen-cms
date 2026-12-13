import type { BlockComponentProps } from '../define';
import type { HeadingProps } from './schema';

export default function Heading({ props, attributes }: BlockComponentProps<HeadingProps>) {
    const Tag = `h${props.level}` as 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';

    return <Tag {...attributes}>{props.text}</Tag>;
}
