import type { BlockComponentProps } from '../define';
import type { SectionProps } from './schema';

export default function Section({ props, attributes, children }: BlockComponentProps<SectionProps>) {
    return (
        <section {...attributes} data-scheme={props.scheme}>
            {children}
        </section>
    );
}
