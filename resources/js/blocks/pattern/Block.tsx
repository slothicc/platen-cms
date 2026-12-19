import type { BlockComponentProps } from '../define';
import type { PatternProps } from './schema';

/** Patterns are expanded into their blocks before rendering, so this only shows when one can't be. */
export default function Pattern({ attributes }: BlockComponentProps<PatternProps>) {
    return (
        <div {...attributes} className={`${attributes.className} pb-placeholder`}>
            This pattern isn't available.
        </div>
    );
}
