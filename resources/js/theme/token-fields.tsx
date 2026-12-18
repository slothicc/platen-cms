import { Plus, X } from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';

import { isSafeCss } from '@/blocks/style';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export type ErrorAt = (...path: (string | number)[]) => string | undefined;

const namePattern = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Unsaved values can be anything, so only safe ones reach the admin's own styles. */
export const safeCss = (value: string) => (isSafeCss(value) ? value : undefined);

/** The theme's own order of names first, since stored documents don't keep their keys in order. */
export function inOrder<Item extends [string, unknown]>(entries: Item[], known: string[]) {
    const rank = (name: string) => {
        const index = known.indexOf(name);
        return index === -1 ? known.length : index;
    };

    return [...entries].sort(([a], [b]) => rank(a) - rank(b));
}

export function FieldError({ message }: { message: string | undefined }) {
    return message ? <p className="mt-1 text-[13px] text-destructive">{message}</p> : null;
}

/** A number that can be typed freely, such as `1.` on the way to `1.25`, and only commits whole numbers. */
export function NumberInput({
    value,
    onChange,
    invalid,
    ...props
}: { value: number; onChange: (value: number) => void; invalid?: boolean } & Omit<
    React.ComponentProps<typeof Input>,
    'value' | 'onChange'
>) {
    const [text, setText] = useState(String(value));

    useEffect(() => setText((current) => (Number(current) === value ? current : String(value))), [value]);

    return (
        <Input
            {...props}
            inputMode="decimal"
            value={text}
            aria-invalid={invalid}
            onChange={(event) => {
                setText(event.target.value);
                const number = Number(event.target.value);
                if (event.target.value.trim() !== '' && Number.isFinite(number)) {
                    onChange(number);
                }
            }}
        />
    );
}

export function ColourInput({
    value,
    onChange,
    label,
    invalid,
}: {
    value: string;
    onChange: (value: string) => void;
    label: string;
    invalid?: boolean;
}) {
    const hex = /^#[0-9a-f]{6}$/i.test(value);

    return (
        <div className="flex items-center gap-2">
            <label
                className="relative size-9 shrink-0 cursor-pointer overflow-hidden rounded-lg border border-input shadow-xs focus-within:ring-3 focus-within:ring-ring/20"
                style={{ backgroundColor: safeCss(value) }}
            >
                <span className="sr-only">Pick {label}</span>
                <input
                    type="color"
                    value={hex ? value : '#000000'}
                    onChange={(event) => onChange(event.target.value)}
                    className="absolute inset-0 size-full cursor-pointer opacity-0"
                />
            </label>
            <Input
                value={value}
                aria-label={label}
                aria-invalid={invalid}
                spellCheck={false}
                className="font-mono text-[13px]"
                onChange={(event) => onChange(event.target.value)}
            />
        </div>
    );
}

/** A name for a new token or scheme, with the button that adds it. */
export function AddName({
    label,
    taken,
    onAdd,
    children,
}: {
    label: string;
    taken: string[];
    onAdd: (name: string, value: string) => void;
    /** Value controls for the new name, such as a text box. */
    children?: (value: string, setValue: (value: string) => void) => ReactNode;
}) {
    const [name, setName] = useState('');
    const [value, setValue] = useState('');
    const valid = namePattern.test(name) && !taken.includes(name);

    const add = () => {
        if (valid) {
            onAdd(name, value);
            setName('');
            setValue('');
        }
    };

    return (
        <div className="flex items-start gap-2">
            <Input
                value={name}
                placeholder={label}
                aria-label={label}
                spellCheck={false}
                className="font-mono text-[13px]"
                onChange={(event) => setName(event.target.value.toLowerCase())}
                onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                        event.preventDefault();
                        add();
                    }
                }}
            />
            {children?.(value, setValue)}
            <Button type="button" variant="outline" disabled={!valid} onClick={add}>
                <Plus />
                Add
            </Button>
        </div>
    );
}

type GroupProps = {
    group: string;
    values: Record<string, string>;
    /** Names blocks depend on: they can be changed but not removed. */
    required: string[];
    onChange: (values: Record<string, string>) => void;
    error: ErrorAt;
    /** A small sample of a value, beside its text. */
    preview?: (value: string) => ReactNode;
    placeholder?: string;
};

/** Named values that share one kind of token, such as the radii or the shadows. */
export function TokenGroup({ group, values, required, onChange, error, preview, placeholder }: GroupProps) {
    return (
        <div className="grid gap-3">
            {inOrder(Object.entries(values), required).map(([name, value]) => (
                <div key={name}>
                    <div className="grid grid-cols-[6.5rem_minmax(0,1fr)_2rem] items-center gap-2">
                        <label htmlFor={`${group}-${name}`} className="truncate font-mono text-[13px]" title={name}>
                            {name}
                        </label>
                        <div className="flex min-w-0 items-center gap-2">
                            {preview && <span className="shrink-0">{preview(value)}</span>}
                            <Input
                                id={`${group}-${name}`}
                                value={value}
                                spellCheck={false}
                                aria-invalid={Boolean(error(group, name))}
                                className="font-mono text-[13px]"
                                onChange={(event) => onChange({ ...values, [name]: event.target.value })}
                            />
                        </div>
                        {required.includes(name) ? (
                            <span />
                        ) : (
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                aria-label={`Remove ${name}`}
                                className="size-8"
                                onClick={() =>
                                    onChange(Object.fromEntries(Object.entries(values).filter(([key]) => key !== name)))
                                }
                            >
                                <X />
                            </Button>
                        )}
                    </div>
                    <FieldError message={error(group, name)} />
                </div>
            ))}
            <AddName
                label="New name"
                taken={Object.keys(values)}
                onAdd={(name, value) => onChange({ ...values, [name]: value })}
            >
                {(value, setValue) => (
                    <Input
                        value={value}
                        placeholder={placeholder ?? 'Value'}
                        aria-label="Value"
                        spellCheck={false}
                        className="font-mono text-[13px]"
                        onChange={(event) => setValue(event.target.value)}
                    />
                )}
            </AddName>
        </div>
    );
}

export function Swatch({ className, style }: { className?: string; style: React.CSSProperties }) {
    return <span className={cn('block size-7 rounded-md border bg-muted', className)} style={style} />;
}
