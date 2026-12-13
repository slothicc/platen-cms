import { Link2, Link2Off, Monitor, RotateCcw, Smartphone, Tablet, Variable, X } from 'lucide-react';
import { type ReactNode, useId, useState } from 'react';

import type { StyleObject, StyleProperty } from '@/blocks/define';
import { resolveValue } from '@/blocks/style';
import { defaultTokens, fluidSize } from '@/blocks/tokens';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select } from '@/components/ui/select';
import { cn } from '@/lib/utils';

import {
    deviceValues,
    type Device,
    effectiveValue,
    setDeviceValue,
    setStateValue,
    stateValue,
    type StyleValue,
} from './responsive';

export type StyleTarget = {
    style: StyleObject | undefined;
    /** What the block looks like without the author's style: its own styling and variant. */
    defaults: StyleObject;
    device: Device;
    state: 'normal' | 'hover';
    onChange: (style: StyleObject | undefined, key: string) => void;
    scope: string;
};

export type Binding = {
    value: StyleValue | undefined;
    /** Shown when the property has no value of its own here: inherited from a larger size or the block. */
    fallback: StyleValue | undefined;
    /** The smaller devices that set their own value. */
    overrides: Device[];
    set: (value: StyleValue | undefined) => void;
};

export function bind(target: StyleTarget, property: StyleProperty): Binding {
    const { style, defaults, device, state, onChange, scope } = target;

    if (state === 'hover') {
        return {
            value: stateValue(style, property, 'hover'),
            fallback: effectiveValue(style, property, device) ?? effectiveValue(defaults, property, device),
            overrides: [],
            set: (value) => onChange(setStateValue(style, property, 'hover', value), `${scope}.hover.${property}`),
        };
    }

    const own = deviceValues(style, property, defaults);

    return {
        value: own[device],
        fallback: effectiveValue(style, property, device) ?? effectiveValue(defaults, property, device),
        overrides: (['tablet', 'mobile'] as const).filter((size) => own[size] !== undefined),
        set: (value) =>
            onChange(setDeviceValue(style, property, device, value, defaults), `${scope}.${device}.${property}`),
    };
}

const deviceIcons = { desktop: Monitor, tablet: Tablet, mobile: Smartphone };

/** A style control's label row, with markers for device overrides and a reset for the current value. */
export function ControlLabel({ id, label, binding }: { id?: string; label: string; binding: Binding }) {
    return (
        <div className="flex min-h-6 items-center gap-1.5">
            <label htmlFor={id} className="flex-1 text-[13px] text-muted-foreground">
                {label}
            </label>
            {binding.overrides.map((device) => {
                const Icon = deviceIcons[device];
                return (
                    <span key={device} title={`Has its own ${device} value`} className="text-primary">
                        <Icon className="size-3" />
                    </span>
                );
            })}
            {binding.value !== undefined && (
                <button
                    type="button"
                    onClick={() => binding.set(undefined)}
                    aria-label={`Reset ${label.toLowerCase()}`}
                    title="Reset"
                    className="inline-flex size-6 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                    <RotateCcw className="size-3" />
                </button>
            )}
        </div>
    );
}

const tokenPattern = /^token:([a-z]+)\.([a-z0-9-]+)$/;

export function parseToken(value: StyleValue | undefined) {
    const match = typeof value === 'string' ? tokenPattern.exec(value) : null;

    return match ? { group: match[1] ?? '', name: match[2] ?? '' } : null;
}

export const tokenValues: Record<string, Record<string, string>> = {
    color: defaultTokens.schemes.light ?? {},
    spacing: defaultTokens.spacing,
    type: Object.fromEntries(
        Object.entries(defaultTokens.typeSteps).map(([name, step]) => [name, fluidSize(step, defaultTokens.type)]),
    ),
    font: defaultTokens.fonts,
    radius: defaultTokens.radius,
    shadow: defaultTokens.shadow,
    gradient: defaultTokens.gradient,
    container: defaultTokens.container,
};

const humanToken = (name: string) => name.charAt(0).toUpperCase() + name.slice(1).replace(/-/g, ' ');

function describe(value: StyleValue | undefined) {
    const token = parseToken(value);
    return token ? humanToken(token.name) : value === undefined ? '' : String(value);
}

/* ---------------------------------------------------------------- Colour */

export function ColorControl({ label, binding }: { label: string; binding: Binding }) {
    const shown = binding.value ?? binding.fallback;
    const token = parseToken(shown);
    const swatch = token ? tokenValues.color?.[token.name] : typeof shown === 'string' ? shown : undefined;
    const hex = typeof binding.value === 'string' && /^#[0-9a-f]{6}$/i.test(binding.value) ? binding.value : '#000000';

    return (
        <div className="grid gap-1">
            <ControlLabel label={label} binding={binding} />
            <Popover>
                <PopoverTrigger className="flex h-8 w-full cursor-pointer items-center gap-2 rounded-lg border border-input bg-surface px-2 text-left text-[13px] shadow-xs hover:bg-muted/50 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/20 focus-visible:outline-none">
                    <Swatch color={swatch} />
                    <span className={cn('truncate', binding.value === undefined && 'text-muted-foreground')}>
                        {shown === undefined ? 'Default' : describe(shown)}
                    </span>
                </PopoverTrigger>
                <PopoverContent>
                    <p className="mb-2 text-xs font-medium text-muted-foreground">Theme colours</p>
                    <div className="grid grid-cols-6 gap-1.5">
                        {Object.entries(tokenValues.color ?? {}).map(([name, color]) => {
                            const value = `token:color.${name}`;
                            return (
                                <button
                                    key={name}
                                    type="button"
                                    title={humanToken(name)}
                                    aria-label={humanToken(name)}
                                    aria-pressed={binding.value === value}
                                    onClick={() => binding.set(value)}
                                    className={cn(
                                        'size-8 cursor-pointer rounded-md border shadow-xs transition-transform hover:scale-105',
                                        binding.value === value &&
                                            'ring-2 ring-primary ring-offset-2 ring-offset-surface',
                                    )}
                                    style={{ background: color }}
                                />
                            );
                        })}
                    </div>
                    <p className="mt-3 mb-2 text-xs font-medium text-muted-foreground">Custom</p>
                    <div className="flex items-center gap-2">
                        <input
                            type="color"
                            aria-label="Pick a colour"
                            value={hex}
                            onChange={(event) => binding.set(event.target.value)}
                            className="h-8 w-10 shrink-0 cursor-pointer rounded-md border bg-surface p-0.5"
                        />
                        <Input
                            aria-label="Colour value"
                            value={token ? '' : typeof binding.value === 'string' ? binding.value : ''}
                            placeholder="#4f46e5 or rgb(…)"
                            onChange={(event) => binding.set(event.target.value || undefined)}
                            className="h-8 font-mono text-[13px]"
                            spellCheck={false}
                        />
                    </div>
                </PopoverContent>
            </Popover>
        </div>
    );
}

function Swatch({ color }: { color: string | undefined }) {
    return (
        <span
            className="size-5 shrink-0 rounded border bg-[repeating-conic-gradient(var(--muted)_0_25%,transparent_0_50%)] bg-size-[8px_8px]"
            style={color ? { background: color } : undefined}
        />
    );
}

/* ---------------------------------------------------------------- Lengths */

type Range = [min: number, max: number, step: number];

export type LengthOptions = {
    /** Units offered, the first being the default. Empty for unitless properties such as line height. */
    units: string[];
    ranges: Record<string, Range>;
    tokens?: string[];
};

const numberPattern = /^(-?\d*\.?\d+)([a-z%]*)$/;

export function parseLength(value: StyleValue | undefined, units: string[]) {
    if (typeof value === 'number') {
        return { number: value, unit: '' };
    }
    const match = typeof value === 'string' ? numberPattern.exec(value.trim()) : null;
    if (!match) {
        return null;
    }
    const unit = match[2] ?? '';
    if (unit === '' ? units.length > 0 && Number(match[1]) !== 0 : !units.includes(unit)) {
        return null;
    }

    return { number: Number(match[1]), unit };
}

export function LengthControl({
    label,
    binding,
    property,
    options,
}: {
    label: string;
    binding: Binding;
    property: StyleProperty;
    options: LengthOptions;
}) {
    const id = useId();
    const { units, ranges, tokens = [] } = options;
    const token = parseToken(binding.value);
    const parsed = parseLength(binding.value, units);
    const fallbackParsed = parseLength(binding.fallback, units);
    const [chosenUnit, setChosenUnit] = useState(parsed?.unit || fallbackParsed?.unit || units[0] || '');
    const unit = parsed?.unit || chosenUnit;
    const [min, max, step] = ranges[unit] ?? ranges[''] ?? [0, 100, 1];
    const raw = binding.value !== undefined && !token && !parsed;

    const write = (number: number) => binding.set(units.length === 0 ? number : `${number}${unit}`);

    return (
        <div className="grid gap-1">
            <ControlLabel id={id} label={label} binding={binding} />
            <div className="flex items-center gap-1.5">
                {token ? (
                    <TokenChip token={token} onClear={() => binding.set(undefined)} />
                ) : raw ? (
                    <Input
                        id={id}
                        value={String(binding.value)}
                        onChange={(event) => binding.set(event.target.value || undefined)}
                        aria-invalid={resolveValue(property, binding.value) === null}
                        className="h-8 font-mono text-[13px]"
                        spellCheck={false}
                    />
                ) : (
                    <>
                        <input
                            type="range"
                            aria-label={`${label} slider`}
                            min={min}
                            max={max}
                            step={step}
                            value={parsed?.number ?? fallbackParsed?.number ?? min}
                            onChange={(event) => write(event.target.valueAsNumber)}
                            className={cn(
                                'h-1.5 min-w-0 flex-1 cursor-pointer accent-primary',
                                !parsed && 'opacity-50',
                            )}
                        />
                        <Input
                            id={id}
                            type="number"
                            step={step}
                            value={parsed?.number ?? ''}
                            placeholder={fallbackParsed ? String(fallbackParsed.number) : describe(binding.fallback)}
                            onChange={(event) =>
                                event.target.value === '' ? binding.set(undefined) : write(event.target.valueAsNumber)
                            }
                            className="h-8 w-16 shrink-0 px-2 text-[13px] tabular-nums"
                        />
                        {units.length > 1 && (
                            <select
                                aria-label={`${label} unit`}
                                value={unit}
                                onChange={(event) => {
                                    setChosenUnit(event.target.value);
                                    if (parsed) binding.set(`${parsed.number}${event.target.value}`);
                                }}
                                className="h-8 shrink-0 cursor-pointer rounded-lg border border-input bg-surface px-1.5 text-xs text-muted-foreground shadow-xs focus-visible:border-ring focus-visible:outline-none"
                            >
                                {units.map((option) => (
                                    <option key={option}>{option}</option>
                                ))}
                            </select>
                        )}
                        {units.length === 1 && (
                            <span className="w-6 shrink-0 text-xs text-muted-foreground">{unit}</span>
                        )}
                    </>
                )}
                {tokens.length > 0 && <TokenMenu groups={tokens} value={binding.value} onPick={binding.set} />}
            </div>
        </div>
    );
}

function TokenChip({ token, onClear }: { token: { group: string; name: string }; onClear: () => void }) {
    return (
        <span className="flex h-8 min-w-0 flex-1 items-center gap-1.5 rounded-lg border border-primary/30 bg-accent px-2 text-[13px] text-accent-foreground">
            <Variable className="size-3.5 shrink-0" />
            <span className="truncate">
                {humanToken(token.name)}
                <span className="ml-1 text-xs opacity-70">{token.group}</span>
            </span>
            <button
                type="button"
                onClick={onClear}
                aria-label="Use a custom value"
                title="Use a custom value"
                className="ml-auto inline-flex size-5 cursor-pointer items-center justify-center rounded hover:bg-primary/15"
            >
                <X className="size-3" />
            </button>
        </span>
    );
}

export function TokenMenu({
    groups,
    value,
    onPick,
}: {
    groups: string[];
    value: StyleValue | undefined;
    onPick: (value: string) => void;
}) {
    return (
        <DropdownMenu>
            <DropdownMenuTrigger
                aria-label="Use a theme value"
                title="Use a theme value"
                className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-input bg-surface text-muted-foreground shadow-xs hover:bg-muted hover:text-foreground data-[state=open]:bg-muted"
            >
                <Variable className="size-3.5" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="max-h-80 min-w-48 overflow-y-auto">
                {groups.map((group) => (
                    <div key={group}>
                        <DropdownMenuLabel>Theme {group}</DropdownMenuLabel>
                        {Object.entries(tokenValues[group] ?? {}).map(([name, resolved]) => (
                            <DropdownMenuItem
                                key={name}
                                onSelect={() => onPick(`token:${group}.${name}`)}
                                className={cn(value === `token:${group}.${name}` && 'bg-accent')}
                            >
                                <span className="flex-1">{humanToken(name)}</span>
                                <span className="max-w-24 truncate font-mono text-xs text-muted-foreground">
                                    {resolved}
                                </span>
                            </DropdownMenuItem>
                        ))}
                    </div>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

/* ---------------------------------------------------------------- Boxes */

/** Splits a shorthand such as `1rem 2rem` into its top, right, bottom and left parts. */
export function splitBox(value: StyleValue | undefined): (string | undefined)[] {
    const parts =
        value === undefined
            ? []
            : String(value)
                  .trim()
                  .split(/\s+(?![^(]*\))/)
                  .filter(Boolean);
    const [top, right = top, bottom = top, left = right] = parts;

    return [top, right, bottom, left];
}

export function joinBox(parts: (string | undefined)[]): string | undefined {
    if (parts.every((part) => part === undefined)) {
        return undefined;
    }
    const [top = '0', right = '0', bottom = '0', left = '0'] = parts.map((part) => part ?? '0');
    if (left === right) {
        if (top === bottom) {
            return top === right ? top : `${top} ${right}`;
        }
        return `${top} ${right} ${bottom}`;
    }

    return `${top} ${right} ${bottom} ${left}`;
}

export function BoxControl({
    label,
    binding,
    property,
    sides = ['Top', 'Right', 'Bottom', 'Left'],
    units,
    tokenGroup,
}: {
    label: string;
    binding: Binding;
    property: StyleProperty;
    sides?: string[];
    units: string[];
    tokenGroup?: string;
}) {
    const id = useId();
    const parts = splitBox(binding.value);
    const fallback = splitBox(binding.fallback);
    const [linked, setLinked] = useState(() => new Set(parts).size <= 1);
    const firstUnit = parts.map((part) => parseLength(part, units)?.unit).find(Boolean);
    const [unit, setUnit] = useState(firstUnit ?? units[0] ?? 'px');

    const show = (part: string | undefined) => {
        const token = parseToken(part);
        if (token && token.group === tokenGroup) return token.name;
        const length = parseLength(part, units);
        return length && length.unit === unit ? String(length.number) : (part ?? '');
    };

    const parse = (text: string) => {
        const trimmed = text.trim();
        if (trimmed === '') return undefined;
        if (/^-?\d*\.?\d+$/.test(trimmed)) return Number(trimmed) === 0 ? '0' : `${trimmed}${unit}`;
        if (tokenGroup && tokenValues[tokenGroup]?.[trimmed] !== undefined) return `token:${tokenGroup}.${trimmed}`;
        return trimmed;
    };

    const setPart = (index: number, text: string) => {
        const part = parse(text);
        binding.set(
            joinBox(linked ? [part, part, part, part] : parts.map((current, at) => (at === index ? part : current))),
        );
    };

    const valid = binding.value === undefined || resolveValue(property, binding.value) !== null;

    return (
        <div className="grid gap-1">
            <ControlLabel id={id} label={label} binding={binding} />
            <div className="flex items-start gap-1.5">
                <div className="grid flex-1 grid-cols-4 gap-1">
                    {sides.map((side, index) => (
                        <label key={side} className="grid gap-0.5 text-center">
                            <Input
                                id={index === 0 ? id : undefined}
                                value={show(parts[index])}
                                placeholder={show(fallback[index]) || '0'}
                                onChange={(event) => setPart(index, event.target.value)}
                                aria-invalid={!valid}
                                aria-label={`${label} ${side.toLowerCase()}`}
                                className="h-8 px-1.5 text-center text-[13px] tabular-nums"
                                spellCheck={false}
                            />
                            <span className="text-[10px] tracking-wide text-muted-foreground uppercase">{side}</span>
                        </label>
                    ))}
                </div>
                <button
                    type="button"
                    onClick={() => setLinked(!linked)}
                    aria-pressed={linked}
                    aria-label={linked ? 'Set sides separately' : 'Link all sides'}
                    title={linked ? 'Linked: all sides change together' : 'Sides change separately'}
                    className={cn(
                        'inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-input shadow-xs',
                        linked ? 'bg-accent text-accent-foreground' : 'bg-surface text-muted-foreground hover:bg-muted',
                    )}
                >
                    {linked ? <Link2 className="size-3.5" /> : <Link2Off className="size-3.5" />}
                </button>
            </div>
            <div className="flex items-center gap-1.5">
                {units.length > 1 && (
                    <select
                        aria-label={`${label} unit`}
                        value={unit}
                        onChange={(event) => setUnit(event.target.value)}
                        className="h-7 cursor-pointer rounded-md border border-input bg-surface px-1.5 text-xs text-muted-foreground"
                    >
                        {units.map((option) => (
                            <option key={option}>{option}</option>
                        ))}
                    </select>
                )}
                {tokenGroup && (
                    <p className="text-[11px] text-muted-foreground">
                        Type a number, or a theme size such as{' '}
                        {Object.keys(tokenValues[tokenGroup] ?? {})
                            .slice(0, 2)
                            .join(', ')}
                        .
                    </p>
                )}
            </div>
        </div>
    );
}

/* ---------------------------------------------------------------- Choices */

export function SelectControl({
    label,
    binding,
    options,
    numeric = false,
}: {
    label: string;
    binding: Binding;
    options: { value: string; label: string }[];
    numeric?: boolean;
}) {
    const id = useId();
    const fallback = options.find((option) => option.value === String(binding.fallback))?.label;

    return (
        <div className="grid gap-1">
            <ControlLabel id={id} label={label} binding={binding} />
            <Select
                id={id}
                value={binding.value === undefined ? '' : String(binding.value)}
                onChange={(event) => {
                    const value = event.target.value;
                    binding.set(value === '' ? undefined : numeric ? Number(value) : value);
                }}
                className="[&_select]:h-8 [&_select]:text-[13px]"
            >
                <option value="">{fallback ? `Default (${fallback})` : 'Default'}</option>
                {options.map((option) => (
                    <option key={option.value} value={option.value}>
                        {option.label}
                    </option>
                ))}
            </Select>
        </div>
    );
}

export function ControlGroup({ children }: { children: ReactNode }) {
    return <div className="grid gap-4">{children}</div>;
}
