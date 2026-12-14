import type { BlockComponentProps } from '../define';
import { shapePaths } from './paths';
import type { ShapeProps } from './schema';

export default function Shape({ props, attributes }: BlockComponentProps<ShapeProps>) {
    const { viewBox, d } = shapePaths[props.shape];

    return (
        <div {...attributes} aria-hidden>
            <svg viewBox={viewBox} preserveAspectRatio="none" fill="currentColor">
                <path d={d} />
            </svg>
        </div>
    );
}
