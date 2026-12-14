import { DatabaseZap, Unlink } from 'lucide-react';

import { type BoundValue, type CollectionData, fieldLabel } from '@/blocks/binding';
import { Button } from '@/components/ui/button';
import { Field as FormField } from '@/components/ui/field';
import { Select } from '@/components/ui/select';
import { Tooltip } from '@/components/ui/tooltip';

import type { BindOption } from './bindings';
import type { Field } from './fields';

/** Where a block's props can take record values from: the collection of the repeat around it. */
export type BindingContext = {
    /** Missing while it loads, or when the repeat has no collection yet. */
    collection: CollectionData['collection'] | undefined;
    /** Binding is part of the layout, so only designers change it. */
    editable: boolean;
};

export function BindButton({ onBind }: { onBind: () => void }) {
    return (
        <Tooltip label="Use a value from each record" side="left">
            <button
                type="button"
                onClick={onBind}
                aria-label="Use a value from each record"
                className="-my-1 flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
                <DatabaseZap className="size-3.5" />
            </button>
        </Tooltip>
    );
}

/** A prop that shows a record value: which one, and a way back to typing the value in. */
export function BoundControl({
    field,
    value,
    options,
    binding,
    error,
    onChange,
}: {
    field: Field;
    value: BoundValue;
    options: BindOption[];
    binding: BindingContext | undefined;
    error?: string;
    onChange: (value: unknown) => void;
}) {
    const known = options.some((option) => option.path === value.$bind);
    // Text props start from the field's name, so a required prop doesn't turn invalid on the spot...
    const typed =
        field.kind === 'text' || field.kind === 'textarea'
            ? fieldLabel(binding?.collection?.fields, value.$bind)
            : undefined;
    const name = binding?.collection?.singularName.toLowerCase() ?? 'record';
    const hint = binding
        ? `Each ${name}'s value shows here.`
        : 'This block needs to be inside a Repeat block to show record values.';

    return (
        <FormField label={field.label} hint={hint} error={error}>
            {(control) => (
                <div className="flex items-center gap-2">
                    <div className="relative min-w-0 flex-1">
                        <DatabaseZap className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-primary" />
                        {binding?.editable ? (
                            <Select
                                {...control}
                                value={value.$bind}
                                onChange={(event) => onChange({ $bind: event.target.value })}
                                className="pl-9"
                            >
                                {!known && (
                                    <option value={value.$bind}>
                                        {fieldLabel(binding.collection?.fields, value.$bind)} (not a field here)
                                    </option>
                                )}
                                {options.map((option) => (
                                    <option key={option.path} value={option.path}>
                                        {option.label}
                                    </option>
                                ))}
                            </Select>
                        ) : (
                            <p
                                id={control.id}
                                className="flex h-9 items-center rounded-lg border bg-muted/40 pr-3 pl-9 text-sm"
                            >
                                {fieldLabel(binding?.collection?.fields, value.$bind)}
                            </p>
                        )}
                    </div>
                    {(binding?.editable ?? true) && (
                        <Tooltip label="Type a value instead">
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                aria-label="Type a value instead"
                                onClick={() => onChange(typed)}
                            >
                                <Unlink />
                            </Button>
                        </Tooltip>
                    )}
                </div>
            )}
        </FormField>
    );
}
