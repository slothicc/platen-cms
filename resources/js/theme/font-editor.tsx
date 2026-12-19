import { Type, X } from 'lucide-react';
import { useState } from 'react';

import type { FontToken, Tokens } from '@/blocks/tokens';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { knownMedia, useMediaItems } from '@/media/library';
import { MediaPicker } from '@/media/media-picker';

import { AddName, type ErrorAt, FieldError, inOrder } from './token-fields';

type Fonts = Tokens['fonts'];

/** The theme's fonts: a fallback stack each, and optionally an uploaded file the site serves itself. */
export function FontEditor({
    fonts,
    required,
    onChange,
    error,
}: {
    fonts: Fonts;
    required: string[];
    onChange: (fonts: Fonts) => void;
    error: ErrorAt;
}) {
    const set = (name: string, font: FontToken) => onChange({ ...fonts, [name]: font });

    return (
        <div className="grid gap-5">
            {inOrder(Object.entries(fonts), required).map(([name, font]) => (
                <fieldset key={name} className="grid gap-3">
                    <legend className="mb-1 flex w-full items-center justify-between">
                        <span className="font-mono text-[13px] font-medium">{name}</span>
                        {!required.includes(name) && (
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() =>
                                    onChange(Object.fromEntries(Object.entries(fonts).filter(([key]) => key !== name)))
                                }
                            >
                                <X />
                                Remove
                            </Button>
                        )}
                    </legend>

                    <Field label="Fallback fonts" error={error('fonts', name, 'stack')}>
                        {(control) => (
                            <Input
                                {...control}
                                value={font.stack}
                                spellCheck={false}
                                className="font-mono text-[13px]"
                                onChange={(event) => set(name, { ...font, stack: event.target.value })}
                            />
                        )}
                    </Field>

                    <FontFile name={name} font={font} error={error} onChange={(next) => set(name, next)} />
                    <FieldError message={error('fonts', name)} />
                </fieldset>
            ))}
            <AddName
                label="New font"
                taken={Object.keys(fonts)}
                onAdd={(name) =>
                    set(name, {
                        stack: 'ui-sans-serif, system-ui, sans-serif',
                        family: null,
                        source: null,
                        weight: null,
                    })
                }
            />
        </div>
    );
}

function FontFile({
    name,
    font,
    error,
    onChange,
}: {
    name: string;
    font: FontToken;
    error: ErrorAt;
    onChange: (font: FontToken) => void;
}) {
    const [picking, setPicking] = useState(false);
    const { items } = useMediaItems(font.source === null ? [] : [font.source]);
    const file = font.source === null ? undefined : items.get(font.source);

    return (
        <div className="grid gap-3 rounded-lg border bg-muted/30 p-3">
            <div className="flex items-center justify-between gap-2">
                <p className="flex min-w-0 items-center gap-2 text-[13px]">
                    <Type className="size-4 shrink-0 text-muted-foreground" />
                    <span className={file ? 'truncate' : 'text-muted-foreground'}>
                        {file?.filename ??
                            (font.source === null ? 'No font file: uses the fallback fonts' : 'Font file')}
                    </span>
                </p>
                <div className="flex shrink-0 gap-1.5">
                    <Button type="button" variant="outline" size="sm" onClick={() => setPicking(true)}>
                        {font.source === null ? 'Choose file' : 'Change'}
                    </Button>
                    {font.source !== null && (
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => onChange({ ...font, family: null, source: null, weight: null })}
                        >
                            Remove
                        </Button>
                    )}
                </div>
            </div>
            <FieldError message={error('fonts', name, 'source')} />

            {font.source !== null && (
                <div className="grid grid-cols-2 gap-3">
                    <Field label="Family name" error={error('fonts', name, 'family')} hint="Used to refer to the file.">
                        {(control) => (
                            <Input
                                {...control}
                                value={font.family ?? ''}
                                spellCheck={false}
                                onChange={(event) => onChange({ ...font, family: event.target.value || null })}
                            />
                        )}
                    </Field>
                    <Field
                        label="Weight"
                        error={error('fonts', name, 'weight')}
                        hint="400, or a range such as 100 900 for a variable font."
                    >
                        {(control) => (
                            <Input
                                {...control}
                                value={font.weight ?? ''}
                                spellCheck={false}
                                className="font-mono text-[13px]"
                                onChange={(event) => onChange({ ...font, weight: event.target.value || null })}
                            />
                        )}
                    </Field>
                </div>
            )}

            <MediaPicker
                open={picking}
                onOpenChange={setPicking}
                multiple={false}
                only="font"
                initial={font.source === null ? [] : [font.source]}
                onChoose={([id]) => {
                    setPicking(false);
                    if (id === undefined) return;
                    const chosen = knownMedia(id);
                    onChange({
                        ...font,
                        source: id,
                        family:
                            font.family ??
                            chosen?.filename
                                .replace(/\.[^.]+$/, '')
                                .replace(/[^A-Za-z0-9 -]+/g, ' ')
                                .trim()
                                .slice(0, 64) ??
                            null,
                        weight: font.weight ?? '400',
                    });
                }}
            />
        </div>
    );
}
