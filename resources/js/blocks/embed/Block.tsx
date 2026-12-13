import type { BlockComponentProps } from '../define';
import type { EmbedProps } from './schema';

/** Turns a YouTube or Vimeo page address into its privacy-friendly player address. */
export function playerUrl(address: string) {
    let url: URL;
    try {
        url = new URL(address);
    } catch {
        return null;
    }

    const host = url.hostname.replace(/^www\./, '');
    const youtube =
        host === 'youtu.be'
            ? url.pathname.slice(1)
            : host === 'youtube.com'
              ? (url.searchParams.get('v') ?? url.pathname.match(/^\/(?:embed|shorts)\/([\w-]+)/)?.[1])
              : null;

    if (youtube && /^[\w-]{6,20}$/.test(youtube)) {
        return `https://www.youtube-nocookie.com/embed/${youtube}`;
    }

    const vimeo = host === 'vimeo.com' ? url.pathname.match(/^\/(\d+)/)?.[1] : null;

    return vimeo ? `https://player.vimeo.com/video/${vimeo}?dnt=1` : null;
}

export default function Embed({ props, attributes }: BlockComponentProps<EmbedProps>) {
    const player = playerUrl(props.url);

    return (
        <div {...attributes}>
            {player ? (
                <iframe
                    src={player}
                    title={props.title}
                    loading="lazy"
                    allow="autoplay; fullscreen; picture-in-picture"
                    allowFullScreen
                />
            ) : (
                <a className="pb-placeholder" href={props.url} rel="noopener noreferrer">
                    {props.title}
                </a>
            )}
        </div>
    );
}
