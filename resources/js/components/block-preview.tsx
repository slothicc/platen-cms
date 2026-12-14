import { Monitor, Smartphone, Tablet } from 'lucide-react';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { boundHandles } from '@/blocks/binding';
import { prepareBlocks } from '@/blocks/document';
import { type BlockOverride, BlockTree } from '@/blocks/render';
import { baseCss, tokensCss } from '@/blocks/tokens';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { useBindingData } from '@/lib/binding-data';

const frameDocument =
    '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<style>html{overflow:hidden}</style></head><body class="pb-root"></body></html>';

export const previewWidths = {
    desktop: { label: 'Desktop', icon: Monitor, width: '100%' },
    tablet: { label: 'Tablet', icon: Tablet, width: '768px' },
    mobile: { label: 'Mobile', icon: Smartphone, width: '390px' },
};

export type PreviewWidth = keyof typeof previewWidths;

export function PreviewWidthPicker({
    value,
    onChange,
}: {
    value: PreviewWidth;
    onChange: (width: PreviewWidth) => void;
}) {
    return (
        <SegmentedControl
            label="Preview width"
            value={value}
            onValueChange={(width) => width && onChange(width)}
            options={Object.entries(previewWidths).map(([width, { label, icon }]) => ({
                value: width as PreviewWidth,
                label,
                icon,
            }))}
        />
    );
}

type BlockPreviewProps = {
    blocks: unknown;
    width?: PreviewWidth;
    /** For the editor: swap how particular blocks render, such as with an inline editor. */
    override?: BlockOverride;
    /** For the editor: the frame's document once it has loaded, to listen for pointer and drag events. */
    onFrame?: (frame: Document | null) => void;
    /** For the editor: extra CSS inside the frame. */
    frameCss?: string;
    /** For the editor: drawn over the frame, in the frame's coordinates (the frame never scrolls itself). */
    overlay?: ReactNode;
};

/**
 * Renders blocks the way the published site will, inside an iframe so the admin's styles and the site's
 * styles never mix and breakpoints respond to the preview's width. Links don't navigate.
 */
export function BlockPreview({
    blocks,
    width = 'desktop',
    override,
    onFrame,
    frameCss = '',
    overlay,
}: BlockPreviewProps) {
    const frame = useRef<HTMLIFrameElement>(null);
    const [body, setBody] = useState<HTMLElement | null>(null);
    const [height, setHeight] = useState(240);
    const handles = useMemo(() => boundHandles(blocks), [blocks]);
    const data = useBindingData(handles);
    const prepared = useMemo(() => prepareBlocks(blocks, undefined, data), [blocks, data]);

    useEffect(() => {
        if (!body) {
            return;
        }

        const resize = new ResizeObserver(() => setHeight(body.ownerDocument.documentElement.scrollHeight));
        resize.observe(body);

        const stopLinks = (event: MouseEvent) => {
            if ((event.target as Element).closest('a')) {
                event.preventDefault();
            }
        };
        body.addEventListener('click', stopLinks);
        onFrame?.(body.ownerDocument);

        return () => {
            resize.disconnect();
            body.removeEventListener('click', stopLinks);
            onFrame?.(null);
        };
    }, [body, onFrame]);

    return (
        <div
            className="relative mx-auto max-w-full transition-[width] duration-300"
            style={{ width: previewWidths[width].width }}
        >
            <iframe
                ref={frame}
                srcDoc={frameDocument}
                onLoad={() => setBody(frame.current?.contentDocument?.body ?? null)}
                title="Page preview"
                className="block w-full border-0 bg-white shadow-sm"
                style={{ height }}
            />
            {overlay}
            {body &&
                createPortal(
                    <>
                        <style>{tokensCss() + baseCss + prepared.css + frameCss}</style>
                        <BlockTree blocks={prepared.blocks} override={override} />
                    </>,
                    body,
                )}
        </div>
    );
}
