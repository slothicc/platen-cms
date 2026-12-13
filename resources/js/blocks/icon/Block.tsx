import { DynamicIcon, type IconName } from 'lucide-react/dynamic';

import type { BlockComponentProps } from '../define';
import type { IconProps } from './schema';

export default function Icon({ props, attributes }: BlockComponentProps<IconProps>) {
    return (
        <span
            {...attributes}
            role={props.label ? 'img' : undefined}
            aria-label={props.label}
            aria-hidden={!props.label}
        >
            <DynamicIcon name={props.name as IconName} fallback={() => null} />
        </span>
    );
}
