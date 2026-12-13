import type { BlockComponentProps } from '../define';
import type { LayerProps } from './schema';

export default function Layer({ attributes, children }: BlockComponentProps<LayerProps>) {
    return <div {...attributes}>{children}</div>;
}
