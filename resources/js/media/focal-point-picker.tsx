import { imageSource, type MediaItem } from './types';

type Point = { x: number; y: number };

const clamp = (value: number) => Math.min(1, Math.max(0, Math.round(value * 1000) / 1000));

/** The image with a marker on its focal point: click or use the arrow keys to move it. */
export function FocalPointPicker({
    item,
    value,
    disabled = false,
    onChange,
}: {
    item: MediaItem;
    value: Point | null;
    disabled?: boolean;
    onChange: (point: Point) => void;
}) {
    const point = value ?? { x: 0.5, y: 0.5 };

    return (
        <div className="flex justify-center overflow-hidden rounded-lg border bg-muted">
            {/* Sized to the image, so a click's position is a position on the image. */}
            <div className="relative">
                <img src={imageSource(item, 640)} alt="" className="block max-h-72 max-w-full" />
                <button
                    type="button"
                    disabled={disabled}
                    aria-label="Focal point"
                    aria-description="Click the image, or use the arrow keys, to choose the part to keep in view when it's cropped."
                    className="absolute inset-0 cursor-crosshair outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset disabled:cursor-default"
                    onClick={(event) => {
                        const box = event.currentTarget.getBoundingClientRect();
                        onChange({
                            x: clamp((event.clientX - box.left) / box.width),
                            y: clamp((event.clientY - box.top) / box.height),
                        });
                    }}
                    onKeyDown={(event) => {
                        const step = event.shiftKey ? 0.1 : 0.02;
                        const moves: Record<string, Point> = {
                            ArrowLeft: { x: point.x - step, y: point.y },
                            ArrowRight: { x: point.x + step, y: point.y },
                            ArrowUp: { x: point.x, y: point.y - step },
                            ArrowDown: { x: point.x, y: point.y + step },
                        };
                        const next = moves[event.key];
                        if (next) {
                            event.preventDefault();
                            onChange({ x: clamp(next.x), y: clamp(next.y) });
                        }
                    }}
                >
                    <span
                        className="pointer-events-none absolute size-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-primary/40 shadow-[0_0_0_1px_rgb(0_0_0/0.4)]"
                        style={{ left: `${point.x * 100}%`, top: `${point.y * 100}%` }}
                    />
                </button>
            </div>
        </div>
    );
}
