import type { BlockComponentProps } from '../define';
import type { StackProps } from './schema';

export default function Stack({ attributes, children }: BlockComponentProps<StackProps>) {
    return <div {...attributes}>{children}</div>;
}
