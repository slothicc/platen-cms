import type { BlockComponentProps } from '../define';
import type { GridProps } from './schema';

export default function Grid({ attributes, children }: BlockComponentProps<GridProps>) {
    return <div {...attributes}>{children}</div>;
}
