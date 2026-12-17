import { ArrowLeft, ArrowRight, ImageOff, Images, Plus, Replace, X } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';

import { mediaValue, useMediaItems } from './library';
import { MediaPicker } from './media-picker';
import { MediaThumbnail } from './media-thumbnail';

/** A media field: one file, or a list of them in order, chosen from the media library. */
export function MediaInput({
    control,
    value,
    multiple,
    onChange,
}: {
    control: { id: string; 'aria-describedby'?: string };
    value: unknown;
    multiple: boolean;
    /** Called with the chosen id, a list of ids for multiple fields, or `null` when cleared. */
    onChange: (value: number | number[] | null) => void;
}) {
    const ids = mediaValue(value);
    const { items, missing } = useMediaItems(ids);
    const [picking, setPicking] = useState(false);

    const save = (next: number[]) => onChange(multiple ? next : (next[0] ?? null));
    const move = (index: number, by: number) => {
        const next = [...ids];
        [next[index], next[index + by]] = [next[index + by], next[index]];
        save(next);
    };

    return (
        <div id={control.id} aria-describedby={control['aria-describedby']} className="grid gap-2">
            {ids.length > 0 && (
                <ul className={multiple ? 'grid grid-cols-3 gap-2' : 'grid'}>
                    {ids.map((id, index) => {
                        const item = items.get(id);
                        return (
                            <li
                                key={id}
                                className="group relative overflow-hidden rounded-lg border bg-muted"
                                title={item?.filename}
                            >
                                <div className={multiple ? 'aspect-square' : 'aspect-video'}>
                                    {item ? (
                                        <MediaThumbnail
                                            item={item}
                                            size={multiple ? 160 : 400}
                                            className="object-contain"
                                        />
                                    ) : (
                                        <div className="flex size-full flex-col items-center justify-center gap-1 p-2 text-center text-[12px] text-muted-foreground">
                                            {missing.includes(id) && (
                                                <>
                                                    <ImageOff className="size-4" />
                                                    This file was removed
                                                </>
                                            )}
                                        </div>
                                    )}
                                </div>
                                <div className="absolute top-1.5 right-1.5 flex gap-1 opacity-0 transition group-focus-within:opacity-100 group-hover:opacity-100">
                                    {multiple && index > 0 && (
                                        <IconButton label="Move earlier" onClick={() => move(index, -1)}>
                                            <ArrowLeft />
                                        </IconButton>
                                    )}
                                    {multiple && index < ids.length - 1 && (
                                        <IconButton label="Move later" onClick={() => move(index, 1)}>
                                            <ArrowRight />
                                        </IconButton>
                                    )}
                                    <IconButton
                                        label={`Remove ${item?.filename ?? 'file'}`}
                                        onClick={() => save(ids.filter((other) => other !== id))}
                                    >
                                        <X />
                                    </IconButton>
                                </div>
                                {!multiple && item && (
                                    <p className="truncate border-t bg-surface px-2.5 py-1.5 text-[12px]">
                                        {item.filename}
                                    </p>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}

            <Button variant="outline" size="sm" className="justify-self-start" onClick={() => setPicking(true)}>
                {ids.length === 0 ? <Images /> : multiple ? <Plus /> : <Replace />}
                {ids.length === 0
                    ? multiple
                        ? 'Choose files'
                        : 'Choose a file'
                    : multiple
                      ? 'Add or change'
                      : 'Replace'}
            </Button>

            <MediaPicker
                open={picking}
                onOpenChange={setPicking}
                multiple={multiple}
                initial={ids}
                onChoose={(chosen) => {
                    save(chosen);
                    setPicking(false);
                }}
            />
        </div>
    );
}

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
    return (
        <button
            type="button"
            aria-label={label}
            title={label}
            onClick={onClick}
            className="inline-flex size-6 cursor-pointer items-center justify-center rounded-md bg-surface/90 text-foreground shadow-sm hover:bg-surface [&_svg]:size-3.5"
        >
            {children}
        </button>
    );
}
