import type { BlockComponentProps } from '../define';
import type { RepeatProps } from './schema';

/** Its children arrive already repeated, once per record. */
export default function Repeat({ attributes, children }: BlockComponentProps<RepeatProps>) {
    return <div {...attributes}>{children}</div>;
}
