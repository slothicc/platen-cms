import type { BlockComponentProps } from '../define';
import type { ContainerProps } from './schema';

export default function Container({ attributes, children }: BlockComponentProps<ContainerProps>) {
    return <div {...attributes}>{children}</div>;
}
