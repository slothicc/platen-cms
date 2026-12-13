import type { BlockComponentProps } from '../define';
import type { ButtonProps } from './schema';

export default function Button({ props, attributes }: BlockComponentProps<ButtonProps>) {
    return (
        <a {...attributes} href={props.href} {...(props.newTab && { target: '_blank', rel: 'noopener noreferrer' })}>
            {props.label}
        </a>
    );
}
