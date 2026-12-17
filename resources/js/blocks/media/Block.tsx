import { sourceSet, useAsset } from '../assets';
import type { BlockComponentProps } from '../define';
import type { MediaProps } from './schema';

/** An image or video from the media library, or a placeholder until one is chosen or while it loads. */
export default function Media({ props, attributes }: BlockComponentProps<MediaProps>) {
    const asset = useAsset(props.media_id);
    const alt = props.alt || asset?.alt || '';
    const focal = props.focal ?? asset?.focalPoint;
    const position = focal ? `${focal.x * 100}% ${focal.y * 100}%` : undefined;

    return (
        <figure {...attributes} data-fit={props.fit}>
            {asset?.kind === 'image' ? (
                <img
                    src={asset.url}
                    srcSet={sourceSet(asset)}
                    sizes="(min-width: 1280px) 1280px, 100vw"
                    width={asset.width ?? undefined}
                    height={asset.height ?? undefined}
                    alt={alt}
                    loading="lazy"
                    decoding="async"
                    style={position ? { objectPosition: position } : undefined}
                />
            ) : asset?.kind === 'video' ? (
                <video
                    src={asset.url}
                    controls
                    preload="metadata"
                    aria-label={alt || undefined}
                    style={position ? { objectPosition: position } : undefined}
                />
            ) : (
                <div className="pb-placeholder" role={alt ? 'img' : undefined} aria-label={alt || undefined}>
                    {props.media_id ? alt || 'Image' : 'Choose an image'}
                </div>
            )}
            {props.caption && <figcaption>{props.caption}</figcaption>}
        </figure>
    );
}
