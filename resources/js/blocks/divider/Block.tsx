import type { BlockComponentProps } from '../define';
import type { DividerProps } from './schema';

export default function Divider({ attributes }: BlockComponentProps<DividerProps>) {
    return <hr {...attributes} />;
}
