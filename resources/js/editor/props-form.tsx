import { DynamicIcon, type IconName, iconNames } from 'lucide-react/dynamic';
import { ImageOff } from 'lucide-react';

import { defaultTokens } from '@/blocks/tokens';
import { Field as FormField } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';

import type { Field } from './fields';
import type { RichTextDoc } from './rich-text';
import { RichTextEditor } from './rich-text-editor';

type Values = Record<string, unknown>;

type PropsFormProps = {
    fields: Field[];
    values: Values;
    errors: Record<string, string>;
    /** `key` names the field being changed, so a run of keystrokes undoes as one step. */
    onChange: (values: Values, key: string) => void;
    /** Prefix for change keys, to tell apart the same field on different blocks. */
    scope: string;
};

/** A form generated from a props schema. Clearing an optional field removes it, so its default applies. */
export function PropsForm({ fields, values, errors, onChange, scope }: PropsFormProps) {
    const set = (name: string, value: unknown) => {
        const next = { ...values };
        if (value === undefined) {
            delete next[name];
        } else {
            next[name] = value;
        }
        onChange(next, `${scope}.${name}`);
    };

    return (
        <div className="grid gap-4">
            {fields.map((field) => (
                <FieldControl
                    key={field.name}
                    field={field}
                    value={values[field.name]}
                    error={errors[field.name]}
                    onChange={(value) => set(field.name, value)}
                    errors={errors}
                    scope={`${scope}.${field.name}`}
                />
            ))}
        </div>
    );
}

function FieldControl({
    field,
    value,
    error,
    errors,
    scope,
    onChange,
}: {
    field: Field;
    value: unknown;
    error?: string;
    errors: Record<string, string>;
    scope: string;
    onChange: (value: unknown) => void;
}) {
    const empty = field.nullable ? null : undefined;
    const text = (input: string) => (input === '' && !field.required ? empty : input);

    if (field.kind === 'boolean') {
        return (
            <div className="flex items-start justify-between gap-4">
                <div>
                    <p className="text-sm font-medium">{field.label}</p>
                    {field.description && <p className="text-[13px] text-muted-foreground">{field.description}</p>}
                </div>
                <Switch
                    checked={value === true}
                    onCheckedChange={(checked) => onChange(checked)}
                    aria-label={field.label}
                />
            </div>
        );
    }

    if (field.kind === 'object') {
        const nested = (value ?? {}) as Values;
        const nestedErrors = Object.fromEntries(
            Object.entries(errors)
                .filter(([key]) => key.startsWith(`${field.name}.`))
                .map(([key, message]) => [key.slice(field.name.length + 1), message]),
        );

        return (
            <fieldset className="grid gap-3 rounded-lg border p-3">
                <legend className="px-1 text-[13px] font-medium">{field.label}</legend>
                {field.description && <p className="-mt-1 text-[13px] text-muted-foreground">{field.description}</p>}
                <PropsForm
                    fields={field.fields ?? []}
                    values={nested}
                    errors={nestedErrors}
                    scope={scope}
                    onChange={(next) => onChange(Object.keys(next).length > 0 ? next : empty)}
                />
            </fieldset>
        );
    }

    return (
        <FormField label={field.label} hint={field.description} error={error}>
            {(control) => {
                switch (field.kind) {
                    case 'richtext':
                        return (
                            <RichTextEditor
                                id={control.id}
                                value={value as RichTextDoc | undefined}
                                onChange={onChange}
                                invalid={control['aria-invalid']}
                            />
                        );
                    case 'textarea':
                        return (
                            <Textarea
                                {...control}
                                value={typeof value === 'string' ? value : ''}
                                maxLength={field.maxLength}
                                onChange={(event) => onChange(text(event.target.value))}
                            />
                        );
                    case 'number':
                        return (
                            <Input
                                {...control}
                                type="number"
                                inputMode={field.integer ? 'numeric' : 'decimal'}
                                step={field.integer ? 1 : 'any'}
                                min={field.min}
                                max={field.max}
                                value={typeof value === 'number' ? value : ''}
                                onChange={(event) =>
                                    onChange(event.target.value === '' ? empty : event.target.valueAsNumber)
                                }
                            />
                        );
                    case 'select':
                    case 'scheme':
                    case 'gradient':
                        return (
                            <Select
                                {...control}
                                value={typeof value === 'string' ? value : ''}
                                onChange={(event) => onChange(text(event.target.value))}
                            >
                                {!field.required && <option value="">Default</option>}
                                {optionsFor(field).map((option) => (
                                    <option key={option} value={option}>
                                        {option}
                                    </option>
                                ))}
                            </Select>
                        );
                    case 'icon':
                        return (
                            <IconInput control={control} value={value} onChange={(input) => onChange(text(input))} />
                        );
                    case 'media':
                        return (
                            <div className="flex items-center gap-3 rounded-lg border border-dashed px-3 py-3 text-[13px] text-muted-foreground">
                                <ImageOff className="size-4 shrink-0" />
                                Choosing images arrives with the media library.
                            </div>
                        );
                    case 'unsupported':
                        return (
                            <p className="text-[13px] text-muted-foreground">This setting can't be edited here yet.</p>
                        );
                    default:
                        return (
                            <Input
                                {...control}
                                value={typeof value === 'string' ? value : ''}
                                maxLength={field.maxLength}
                                onChange={(event) => onChange(text(event.target.value))}
                            />
                        );
                }
            }}
        </FormField>
    );
}

function optionsFor(field: Field) {
    switch (field.kind) {
        case 'scheme':
            return Object.keys(defaultTokens.schemes);
        case 'gradient':
            return Object.keys(defaultTokens.gradient);
        default:
            return field.options ?? [];
    }
}

const iconList = new Set<string>(iconNames);

function IconInput({
    control,
    value,
    onChange,
}: {
    control: { id: string; 'aria-invalid': boolean; 'aria-describedby'?: string };
    value: unknown;
    onChange: (value: string) => void;
}) {
    const name = typeof value === 'string' ? value : '';

    return (
        <div className="flex items-center gap-2">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border bg-muted/50">
                {iconList.has(name) ? (
                    <DynamicIcon name={name as IconName} className="size-4" />
                ) : (
                    <span className="size-4" />
                )}
            </span>
            <Input
                {...control}
                list={`${control.id}-icons`}
                value={name}
                onChange={(event) => onChange(event.target.value)}
            />
            <datalist id={`${control.id}-icons`}>
                {iconNames.map((icon) => (
                    <option key={icon} value={icon} />
                ))}
            </datalist>
        </div>
    );
}
