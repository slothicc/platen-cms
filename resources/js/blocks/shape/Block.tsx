import type { BlockComponentProps } from '../define';
import type { ShapeProps } from './schema';

const paths: Record<ShapeProps['shape'], { viewBox: string; d: string }> = {
    circle: { viewBox: '0 0 100 100', d: 'M50 0a50 50 0 1 1 0 100a50 50 0 1 1 0-100Z' },
    square: { viewBox: '0 0 100 100', d: 'M0 0h100v100H0Z' },
    pill: { viewBox: '0 0 200 100', d: 'M50 0h100a50 50 0 0 1 0 100H50A50 50 0 0 1 50 0Z' },
    blob: {
        viewBox: '0 0 100 100',
        d: 'M78 15c10 9 17 24 15 38s-11 28-24 35-30 8-42 1S5 66 4 52s4-30 15-39S43 1 55 2s14 4 23 13Z',
    },
    wave: { viewBox: '0 0 800 100', d: 'M0 60c100-40 200-40 300 0s200 40 300 0 150-30 200-10v50H0Z' },
    arch: { viewBox: '0 0 100 100', d: 'M0 100V50a50 50 0 0 1 100 0v50Z' },
};

export default function Shape({ props, attributes }: BlockComponentProps<ShapeProps>) {
    const { viewBox, d } = paths[props.shape];

    return (
        <div {...attributes} aria-hidden>
            <svg viewBox={viewBox} preserveAspectRatio="none" fill="currentColor">
                <path d={d} />
            </svg>
        </div>
    );
}
