import type { BlockComponentProps } from '../define';
import type { MediaProps } from './schema';

/** Shows a placeholder until the media library (a later module) can resolve `media_id` to a file. */
export default function Media({ props, attributes }: BlockComponentProps<MediaProps>) {
    return (
        <figure {...attributes} data-fit={props.fit}>
            <div className="pb-placeholder" role={props.alt ? 'img' : undefined} aria-label={props.alt || undefined}>
                {props.alt || 'Image'}
            </div>
            {props.caption && <figcaption>{props.caption}</figcaption>}
        </figure>
    );
}
