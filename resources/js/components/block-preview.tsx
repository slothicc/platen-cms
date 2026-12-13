import { Monitor, Smartphone, Tablet } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { blockSelector, prepareBlocks } from '@/blocks/document';
import { BlockTree } from '@/blocks/render';
import { baseCss, tokensCss } from '@/blocks/tokens';
import { SegmentedControl } from '@/components/ui/segmented-control';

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
            onValueChange={onChange}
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
    /** In the editor: the highlighted block, and a callback for clicks on blocks. */
    selectedId?: string | null;
    onSelect?: (id: string | null) => void;
};

/** Outlines for the editor, in the admin's own primary colour, read when the frame loads. */
function selectionCss(selectedId: string | null | undefined) {
    const primary = getComputedStyle(document.documentElement).getPropertyValue('--primary').trim() || 'blue';
    const selected = selectedId
        ? `${blockSelector(selectedId)}{outline:2px solid ${primary}!important;outline-offset:-2px}`
        : '';

    return `[data-block]{cursor:default}[data-block]:hover:not(:has([data-block]:hover)){outline:1px dashed ${primary};outline-offset:-1px}${selected}`;
}

/**
 * Renders blocks the way the published site will, inside an iframe so the admin's styles and the site's
 * styles never mix and breakpoints respond to the preview's width. Links don't navigate.
 */
export function BlockPreview({ blocks, width = 'desktop', selectedId, onSelect }: BlockPreviewProps) {
    const frame = useRef<HTMLIFrameElement>(null);
    const [body, setBody] = useState<HTMLElement | null>(null);
    const [height, setHeight] = useState(240);
    const prepared = useMemo(() => prepareBlocks(blocks), [blocks]);

    useEffect(() => {
        if (!body) {
            return;
        }

        const resize = new ResizeObserver(() => setHeight(body.ownerDocument.documentElement.scrollHeight));
        resize.observe(body);

        const click = (event: MouseEvent) => {
            const target = event.target as Element;
            if (target.closest('a')) {
                event.preventDefault();
            }
            onSelect?.(target.closest('[data-block]')?.getAttribute('data-block') ?? null);
        };
        body.addEventListener('click', click);

        return () => {
            resize.disconnect();
            body.removeEventListener('click', click);
        };
    }, [body, onSelect]);

    useEffect(() => {
        if (body && selectedId) {
            body.querySelector(blockSelector(selectedId))?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }
    }, [body, selectedId]);

    return (
        <>
            <iframe
                ref={frame}
                srcDoc={frameDocument}
                onLoad={() => setBody(frame.current?.contentDocument?.body ?? null)}
                title="Page preview"
                className="mx-auto block max-w-full border-0 bg-white shadow-sm transition-[width] duration-300"
                style={{ width: previewWidths[width].width, height }}
            />
            {body &&
                createPortal(
                    <>
                        <style>{tokensCss() + baseCss + prepared.css}</style>
                        {onSelect && <style>{selectionCss(selectedId)}</style>}
                        <BlockTree blocks={prepared.blocks} />
                    </>,
                    body,
                )}
        </>
    );
}
