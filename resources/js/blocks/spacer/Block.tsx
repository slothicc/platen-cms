import type { BlockComponentProps } from '../define';
import type { SpacerProps } from './schema';

export default function Spacer({ attributes }: BlockComponentProps<SpacerProps>) {
    return <div {...attributes} aria-hidden />;
}
