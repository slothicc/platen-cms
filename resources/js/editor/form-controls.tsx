import { Check, X } from 'lucide-react';
import { createContext, useContext, useState } from 'react';

import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

type Control = { id: string; 'aria-invalid': boolean; 'aria-describedby'?: string };
type Choice = { value: string; label: string };

/** Records that relation fields can point at, keyed by collection handle. */
export type RelationOptions = Record<string, { id: string; title: string }[]>;

const RelationOptionsContext = createContext<RelationOptions>({});

export const RelationOptionsProvider = RelationOptionsContext.Provider;

/** Several choices from a short list, as toggles. */
export function ChoiceToggles({
    control,
    choices,
    value,
    onChange,
}: {
    control: Control;
    choices: Choice[];
    value: unknown;
    onChange: (value: string[] | undefined) => void;
}) {
    const chosen = Array.isArray(value) ? (value as string[]) : [];
    const toggle = (choice: string) => {
        const next = chosen.includes(choice) ? chosen.filter((item) => item !== choice) : [...chosen, choice];
        onChange(next.length > 0 ? next : undefined);
    };

    return (
        <div
            id={control.id}
            role="group"
            aria-describedby={control['aria-describedby']}
            className="flex flex-wrap gap-1.5"
        >
            {choices.map((choice) => {
                const on = chosen.includes(choice.value);
                return (
                    <button
                        key={choice.value}
                        type="button"
                        aria-pressed={on}
                        onClick={() => toggle(choice.value)}
                        className={cn(
                            'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[13px] transition-colors',
                            on
                                ? 'border-primary/40 bg-primary/10 text-primary'
                                : 'text-muted-foreground hover:bg-muted',
                        )}
                    >
                        {on && <Check className="size-3.5" />}
                        {choice.label}
                    </button>
                );
            })}
        </div>
    );
}

/** Picks one record, or several, from another collection. */
export function RelationInput({
    control,
    collection,
    multiple,
    value,
    onChange,
}: {
    control: Control;
    collection: string;
    multiple: boolean;
    value: unknown;
    onChange: (value: unknown) => void;
}) {
    const records = useContext(RelationOptionsContext)[collection] ?? [];
    const title = (id: string) => records.find((record) => record.id === id)?.title ?? 'Missing record';

    if (!multiple) {
        return (
            <Select
                {...control}
                value={typeof value === 'string' ? value : ''}
                onChange={(event) => onChange(event.target.value || undefined)}
            >
                <option value="">None</option>
                {records.map((record) => (
                    <option key={record.id} value={record.id}>
                        {record.title}
                    </option>
                ))}
            </Select>
        );
    }

    const chosen = Array.isArray(value) ? (value as string[]) : [];
    const remaining = records.filter((record) => !chosen.includes(record.id));
    const set = (next: string[]) => onChange(next.length > 0 ? next : undefined);

    return (
        <div className="grid gap-2">
            {chosen.length > 0 && (
                <ul className="flex flex-wrap gap-1.5">
                    {chosen.map((id) => (
                        <li
                            key={id}
                            className="inline-flex h-7 items-center gap-1 rounded-md border bg-muted/50 pr-1 pl-2.5 text-[13px]"
                        >
                            {title(id)}
                            <button
                                type="button"
                                aria-label={`Remove ${title(id)}`}
                                onClick={() => set(chosen.filter((item) => item !== id))}
                                className="inline-flex size-5 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
                            >
                                <X className="size-3" />
                            </button>
                        </li>
                    ))}
                </ul>
            )}
            <Select
                {...control}
                value=""
                disabled={remaining.length === 0}
                onChange={(event) => event.target.value && set([...chosen, event.target.value])}
            >
                <option value="">{records.length === 0 ? 'No records to choose from yet' : 'Add…'}</option>
                {remaining.map((record) => (
                    <option key={record.id} value={record.id}>
                        {record.title}
                    </option>
                ))}
            </Select>
        </div>
    );
}

/** Structured data typed as JSON. Text that doesn't parse yet stays local until it does. */
export function JsonInput({
    control,
    value,
    onChange,
}: {
    control: Control;
    value: unknown;
    onChange: (value: unknown) => void;
}) {
    const [text, setText] = useState(() => (value === undefined ? '' : JSON.stringify(value, null, 2)));
    const [invalid, setInvalid] = useState(false);

    return (
        <div className="grid gap-1">
            <Textarea
                {...control}
                aria-invalid={control['aria-invalid'] || invalid}
                value={text}
                rows={6}
                spellCheck={false}
                className="font-mono text-[13px]"
                onChange={(event) => {
                    setText(event.target.value);
                    if (event.target.value.trim() === '') {
                        setInvalid(false);
                        onChange(undefined);
                        return;
                    }
                    try {
                        onChange(JSON.parse(event.target.value));
                        setInvalid(false);
                    } catch {
                        setInvalid(true);
                    }
                }}
            />
            {invalid && <p className="text-[13px] text-destructive">This isn't valid JSON yet.</p>}
        </div>
    );
}
