import { Play, X } from 'lucide-react';
import { type CSSProperties, useEffect, useRef, useState } from 'react';

import {
    type EffectPreset,
    effectProperties,
    type EffectState,
    type EffectTrigger,
    effectTriggers,
} from '@/blocks/effects';
import type { Tokens } from '@/blocks/tokens';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

import { AddName, type ErrorAt, FieldError, NumberInput } from './token-fields';

type Props = {
    tokens: Tokens;
    edit: (change: (draft: Tokens) => void) => void;
    error: ErrorAt;
};

type Property = keyof EffectState;

const properties: Record<Property, { label: string; hint: string; initial: string | number }> = {
    opacity: { label: 'Opacity', hint: '0 is invisible, 1 is solid', initial: 0 },
    translateX: { label: 'Move sideways', hint: 'rem, px or %; negative moves left', initial: '1rem' },
    translateY: { label: 'Move up or down', hint: 'rem, px or %; negative moves up', initial: '2rem' },
    scale: { label: 'Scale', hint: '1 is the block’s own size', initial: 1.05 },
    rotate: { label: 'Rotate', hint: 'Degrees', initial: 5 },
    blur: { label: 'Blur', hint: 'rem, em or px', initial: '4px' },
    shadow: { label: 'Shadow', hint: 'One of the theme’s shadows', initial: '' },
};

const numeric: Property[] = ['opacity', 'scale', 'rotate'];

/** Gives a preset a different trigger, keeping what it already changes where that still makes sense. */
function withTrigger(preset: EffectPreset, trigger: EffectTrigger, tokens: Tokens): EffectPreset {
    const kept = { ...(preset.from ?? preset.to ?? { opacity: 0 }) };
    const timing = {
        duration: preset.duration ?? Object.keys(tokens.duration)[0],
        easing: preset.easing ?? Object.keys(tokens.easing)[0],
    };

    if (trigger === 'hover') {
        return { trigger, to: kept, ...timing };
    }

    delete kept.shadow;

    return trigger === 'in-view'
        ? { trigger, from: kept, ...timing }
        : { trigger, from: preset.from ?? kept, ...(preset.to && { to: preset.to }) };
}

/** The theme's effect presets, each with a preview that plays it. */
export function EffectsEditor({ tokens, edit, error }: Props) {
    const presets = Object.entries(tokens.effects ?? {});
    const change = (name: string, next: EffectPreset) => edit((draft) => void (draft.effects[name] = next));

    return (
        <div className="grid gap-4">
            {presets.length === 0 && <p className="text-[13px] text-muted-foreground">No effects yet.</p>}

            {presets.map(([name, preset]) => (
                <div key={name} className="grid gap-3 rounded-lg border bg-muted/30 p-3">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="mr-auto font-mono text-[13px] font-medium">{name}</span>
                        <Select
                            aria-label={`When ${name} plays`}
                            value={preset.trigger}
                            onChange={(event) =>
                                change(name, withTrigger(preset, event.target.value as EffectTrigger, tokens))
                            }
                        >
                            {Object.entries(effectTriggers).map(([trigger, { label }]) => (
                                <option key={trigger} value={trigger}>
                                    {label}
                                </option>
                            ))}
                        </Select>
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Remove ${name}`}
                            className="size-8"
                            onClick={() => edit((draft) => void delete draft.effects[name])}
                        >
                            <X />
                        </Button>
                    </div>
                    <p className="-mt-1 text-[13px] text-muted-foreground">
                        {effectTriggers[preset.trigger]?.description}
                    </p>
                    <FieldError message={error('effects', name) ?? error('effects', name, 'trigger')} />

                    <div className="grid gap-4">
                        {preset.trigger !== 'hover' && (
                            <StateEditor
                                title={preset.trigger === 'scroll' ? 'When it enters the screen' : 'Starts as'}
                                state={preset.from}
                                tokens={tokens}
                                error={(...path) => error('effects', name, 'from', ...path)}
                                onChange={(from) => change(name, { ...preset, from })}
                            />
                        )}
                        {preset.trigger !== 'in-view' && (
                            <StateEditor
                                title={preset.trigger === 'scroll' ? 'When it leaves the screen' : 'While hovered'}
                                state={preset.to}
                                shadows={preset.trigger === 'hover'}
                                tokens={tokens}
                                error={(...path) => error('effects', name, 'to', ...path)}
                                onChange={(to) => change(name, { ...preset, to })}
                            />
                        )}
                    </div>

                    {preset.trigger !== 'scroll' && (
                        <div className="grid gap-3">
                            {(['duration', 'easing'] as const).map((key) => (
                                <div key={key}>
                                    <Select
                                        aria-label={`${name} ${key}`}
                                        value={preset[key] ?? ''}
                                        onChange={(event) =>
                                            change(name, { ...preset, [key]: event.target.value || undefined })
                                        }
                                    >
                                        <option value="">Default {key}</option>
                                        {Object.keys(tokens[key]).map((token) => (
                                            <option key={token} value={token}>
                                                {key === 'duration' ? 'Duration' : 'Easing'}: {token}
                                            </option>
                                        ))}
                                    </Select>
                                    <FieldError message={error('effects', name, key)} />
                                </div>
                            ))}
                        </div>
                    )}

                    <EffectDemo preset={preset} tokens={tokens} />
                </div>
            ))}

            <AddName
                label="New effect"
                taken={presets.map(([name]) => name)}
                onAdd={(name) =>
                    change(name, {
                        trigger: 'in-view',
                        from: { opacity: 0 },
                        duration: Object.keys(tokens.duration)[0],
                        easing: Object.keys(tokens.easing)[0],
                    })
                }
            />
        </div>
    );
}

function StateEditor({
    title,
    state,
    shadows = false,
    tokens,
    error,
    onChange,
}: {
    title: string;
    state: EffectState | undefined;
    shadows?: boolean;
    tokens: Tokens;
    error: ErrorAt;
    onChange: (state: EffectState) => void;
}) {
    const current = state ?? {};
    const present = (Object.keys(properties) as Property[]).filter((key) => key in current);
    const addable = (Object.keys(properties) as Property[]).filter(
        (key) => !(key in current) && (key !== 'shadow' || shadows),
    );
    const set = (key: Property, value: string | number | undefined) => {
        const next = { ...current, [key]: value } as EffectState;
        if (value === undefined) {
            delete next[key];
        }
        onChange(next);
    };

    return (
        <fieldset className="grid content-start gap-2">
            <legend className="mb-1 text-[13px] font-medium">{title}</legend>
            {present.map((key) => (
                <div key={key}>
                    <div className="grid grid-cols-[6.5rem_minmax(0,1fr)_2rem] items-center gap-2">
                        <label
                            htmlFor={`${title}-${key}`}
                            className="truncate text-[13px]"
                            title={properties[key].hint}
                        >
                            {properties[key].label}
                        </label>
                        {key === 'shadow' ? (
                            <Select
                                id={`${title}-${key}`}
                                value={current.shadow ?? ''}
                                onChange={(event) => set(key, event.target.value)}
                            >
                                <option value="" disabled>
                                    Choose…
                                </option>
                                {Object.keys(tokens.shadow).map((name) => (
                                    <option key={name} value={name}>
                                        {name}
                                    </option>
                                ))}
                            </Select>
                        ) : numeric.includes(key) ? (
                            <NumberInput
                                id={`${title}-${key}`}
                                value={current[key] as number}
                                invalid={Boolean(error(key))}
                                className="font-mono text-[13px]"
                                onChange={(value) => set(key, value)}
                            />
                        ) : (
                            <Input
                                id={`${title}-${key}`}
                                value={String(current[key] ?? '')}
                                spellCheck={false}
                                aria-invalid={Boolean(error(key))}
                                className="font-mono text-[13px]"
                                onChange={(event) => set(key, event.target.value)}
                            />
                        )}
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Remove ${properties[key].label.toLowerCase()}`}
                            className="size-8"
                            onClick={() => set(key, undefined)}
                        >
                            <X />
                        </Button>
                    </div>
                    <FieldError message={error(key)} />
                </div>
            ))}
            <FieldError message={error()} />
            {addable.length > 0 && (
                <Select
                    aria-label={`Add to “${title}”`}
                    value=""
                    onChange={(event) => {
                        const key = event.target.value as Property;
                        set(key, key === 'shadow' ? (Object.keys(tokens.shadow)[0] ?? '') : properties[key].initial);
                    }}
                >
                    <option value="">Change something…</option>
                    {addable.map((key) => (
                        <option key={key} value={key}>
                            {properties[key].label}
                        </option>
                    ))}
                </Select>
            )}
        </fieldset>
    );
}

/** Time values are CSS times, such as `600ms` or `0.6s`. */
function milliseconds(value: string | undefined) {
    const match = /^([0-9]*\.?[0-9]+)(ms|s)$/.exec(value ?? '');

    return match ? Number(match[1]) * (match[2] === 's' ? 1000 : 1) : 400;
}

/**
 * Plays a preset on a sample box with the Web Animations API, from the same properties the published
 * site's CSS uses. Scroll effects are scrubbed with a slider, since there is no page to scroll here.
 */
function EffectDemo({ preset, tokens }: { preset: EffectPreset; tokens: Tokens }) {
    const box = useRef<HTMLDivElement>(null);
    const [hovered, setHovered] = useState(false);
    const [progress, setProgress] = useState(0);
    const shadow = (name: string) => tokens.shadow[name];
    const from = effectProperties(preset.from, shadow);
    const to = effectProperties(preset.to, shadow);
    const duration = milliseconds(tokens.duration[preset.duration ?? '']);
    const easing = tokens.easing[preset.easing ?? ''] ?? 'ease';
    const scrubbed = preset.trigger === 'scroll';
    const key = JSON.stringify([from, to]);

    const play = () => {
        box.current?.animate([from, {}], { duration, easing });
    };

    useEffect(() => {
        if (!scrubbed || !box.current) {
            return;
        }

        const animation = box.current.animate([from, to], { duration: 1000, easing: 'linear', fill: 'both' });
        animation.pause();
        animation.currentTime = progress * 10;

        return () => animation.cancel();
        // The keyframes are compared by value, so typing in the editor doesn't restart it every render...
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [scrubbed, key, progress]);

    return (
        <div className="grid gap-2 rounded-md border bg-surface p-3">
            <div className="flex items-center justify-between gap-2">
                <Badge>Preview</Badge>
                {preset.trigger === 'in-view' && (
                    <Button type="button" variant="outline" size="sm" onClick={play}>
                        <Play />
                        Play
                    </Button>
                )}
                {scrubbed && (
                    <input
                        type="range"
                        min={0}
                        max={100}
                        value={progress}
                        aria-label="Scroll position"
                        className="w-40 accent-primary"
                        onChange={(event) => setProgress(Number(event.target.value))}
                    />
                )}
                {preset.trigger === 'hover' && <span className="text-[13px] text-muted-foreground">Hover the box</span>}
            </div>
            <div className="flex h-24 items-center justify-center overflow-hidden rounded-sm bg-muted/50">
                <div
                    ref={box}
                    onPointerEnter={() => setHovered(true)}
                    onPointerLeave={() => setHovered(false)}
                    className="size-14 rounded-lg bg-primary"
                    style={
                        preset.trigger === 'hover'
                            ? ({
                                  transition: `all ${duration}ms ${easing}`,
                                  ...(hovered ? to : {}),
                              } as CSSProperties)
                            : undefined
                    }
                />
            </div>
        </div>
    );
}
