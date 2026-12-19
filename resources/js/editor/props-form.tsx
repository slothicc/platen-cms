import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { DynamicIcon, type IconName, iconNames } from 'lucide-react/dynamic';
import type { ReactNode } from 'react';

import { isBound } from '@/blocks/binding';
import { isParam } from '@/blocks/patterns';
import { shapePaths } from '@/blocks/shape/paths';
import { type Tokens } from '@/blocks/tokens';
import { useTokens } from '@/blocks/tokens-context';
import { Button } from '@/components/ui/button';
import { Field as FormField } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { MediaInput } from '@/media/media-input';

import { bindable, bindOptions } from './bindings';
import { BindButton, type BindingContext, BoundControl, ParamButton, ParamControl } from './bound-field';
import { type Field, humanize } from './fields';
import { paramOptions } from './parameters';
import { ChoiceToggles, JsonInput, RelationInput } from './form-controls';
import { LinkField } from './link-picker';
import type { RichTextDoc } from './rich-text';
import { RichTextEditor } from './rich-text-editor';
import { VisualPicker } from './visual-picker';

type Values = Record<string, unknown>;

type PropsFormProps = {
    fields: Field[];
    values: Values;
    errors: Record<string, string>;
    /** `key` names the field being changed, so a run of keystrokes undoes as one step. */
    onChange: (values: Values, key: string) => void;
    /** Prefix for change keys, to tell apart the same field on different blocks. */
    scope: string;
    /** The page values props can show instead of typed ones. */
    binding?: BindingContext;
};

/** A form generated from a props schema. Clearing an optional field removes it, so its default applies. */
export function PropsForm({ fields, values, errors, onChange, scope, binding }: PropsFormProps) {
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
            {fields.map((field) => {
                const value = values[field.name];
                const options = binding && bindable(field.kind) ? bindOptions(binding.fields, field.kind) : [];

                const parameters = binding?.parameters ? paramOptions(binding.parameters, field.kind) : [];

                if (isParam(value)) {
                    return (
                        <ParamControl
                            key={field.name}
                            field={field}
                            value={value}
                            options={parameters}
                            error={errors[field.name]}
                            onChange={(next) => set(field.name, next)}
                        />
                    );
                }

                if (isBound(value)) {
                    return (
                        <BoundControl
                            key={field.name}
                            field={field}
                            value={value}
                            options={options}
                            binding={binding}
                            error={errors[field.name]}
                            onChange={(next) => set(field.name, next)}
                        />
                    );
                }

                const [first] = options;
                return (
                    <FieldControl
                        key={field.name}
                        field={field}
                        value={value}
                        error={errors[field.name]}
                        onChange={(next) => set(field.name, next)}
                        errors={errors}
                        scope={`${scope}.${field.name}`}
                        aside={
                            binding?.editable && (
                                <span className="flex items-center gap-1">
                                    {parameters[0] && (
                                        <ParamButton onUse={() => set(field.name, { $param: parameters[0]!.handle })} />
                                    )}
                                    {first && <BindButton onBind={() => set(field.name, { $bind: first.path })} />}
                                </span>
                            )
                        }
                    />
                );
            })}
        </div>
    );
}

function FieldControl({
    field,
    value,
    error,
    errors,
    scope,
    aside,
    onChange,
}: {
    field: Field;
    value: unknown;
    error?: string;
    errors: Record<string, string>;
    scope: string;
    /** Beside the label, such as a way to bind the prop to record data. */
    aside?: ReactNode;
    onChange: (value: unknown) => void;
}) {
    const tokens = useTokens();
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

    if (field.kind === 'repeater') {
        return <RepeaterControl field={field} value={value} errors={errors} scope={scope} onChange={onChange} />;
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
        <FormField label={field.label} hint={field.description} error={error} aside={aside}>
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
                                {!field.required && <option value="">{field.choices ? 'None' : 'Default'}</option>}
                                {(
                                    field.choices ??
                                    optionsFor(field, tokens).map((option) => ({ value: option, label: option }))
                                ).map((option) => (
                                    <option key={option.value} value={option.value}>
                                        {option.label}
                                    </option>
                                ))}
                            </Select>
                        );
                    case 'multiselect':
                        return (
                            <ChoiceToggles
                                control={control}
                                choices={field.choices ?? []}
                                value={value}
                                onChange={onChange}
                            />
                        );
                    case 'date':
                    case 'datetime':
                        return (
                            <Input
                                {...control}
                                type={field.kind === 'date' ? 'date' : 'datetime-local'}
                                value={typeof value === 'string' ? value : ''}
                                onChange={(event) => onChange(event.target.value || empty)}
                                className="sm:max-w-64"
                            />
                        );
                    case 'relation':
                        return (
                            <RelationInput
                                control={control}
                                collection={field.collection ?? ''}
                                multiple={field.multiple ?? false}
                                value={value}
                                onChange={onChange}
                            />
                        );
                    case 'json':
                        return <JsonInput control={control} value={value} onChange={onChange} />;
                    case 'icon':
                        return (
                            <VisualPicker
                                control={control}
                                value={typeof value === 'string' ? value : ''}
                                options={iconNames}
                                featured={popularIcons}
                                label={optionLabel}
                                preview={iconPreview}
                                onChange={onChange}
                                columns={8}
                                searchLabel="Search icons"
                            />
                        );
                    case 'shape':
                        return (
                            <VisualPicker
                                control={control}
                                value={typeof value === 'string' ? value : ''}
                                options={field.options ?? []}
                                label={optionLabel}
                                preview={shapePreview}
                                onChange={onChange}
                                columns={4}
                                searchLabel="Search shapes"
                            />
                        );
                    case 'link':
                        return (
                            <LinkField
                                control={control}
                                value={typeof value === 'string' ? value : ''}
                                onChange={onChange}
                            />
                        );
                    case 'media':
                        return (
                            <MediaInput
                                control={control}
                                value={value}
                                multiple={field.multiple ?? false}
                                onChange={onChange}
                            />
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

/** A list of items that share fields, such as the links on a team member. */
function RepeaterControl({
    field,
    value,
    errors,
    scope,
    onChange,
}: {
    field: Field;
    value: unknown;
    errors: Record<string, string>;
    scope: string;
    onChange: (value: unknown) => void;
}) {
    const items = Array.isArray(value) ? (value as Values[]) : [];
    const set = (next: Values[]) => onChange(next.length > 0 ? next : undefined);
    const move = (index: number, by: number) => {
        const next = [...items];
        const [item] = next.splice(index, 1);
        next.splice(index + by, 0, item ?? {});
        set(next);
    };
    const full = field.max !== undefined && items.length >= field.max;
    const itemErrors = (index: number) =>
        Object.fromEntries(
            Object.entries(errors)
                .filter(([key]) => key.startsWith(`${field.name}.${index}.`))
                .map(([key, message]) => [key.slice(`${field.name}.${index}.`.length), message]),
        );

    return (
        <fieldset className="grid gap-2">
            <legend className="mb-1.5 text-sm font-medium">{field.label}</legend>
            {field.description && <p className="-mt-1 text-[13px] text-muted-foreground">{field.description}</p>}
            {errors[field.name] && <p className="text-[13px] text-destructive">{errors[field.name]}</p>}
            {items.map((item, index) => (
                // Items have no identity beyond their position...
                // eslint-disable-next-line react/no-array-index-key
                <div key={index} className="rounded-lg border">
                    <div className="flex items-center gap-1 border-b bg-muted/40 py-1 pr-1 pl-3">
                        <span className="flex-1 text-[13px] font-medium text-muted-foreground">Item {index + 1}</span>
                        <Button
                            variant="ghost"
                            size="icon"
                            className="size-7"
                            aria-label={`Move item ${index + 1} up`}
                            disabled={index === 0}
                            onClick={() => move(index, -1)}
                        >
                            <ArrowUp />
                        </Button>
                        <Button
                            variant="ghost"
                            size="icon"
                            className="size-7"
                            aria-label={`Move item ${index + 1} down`}
                            disabled={index === items.length - 1}
                            onClick={() => move(index, 1)}
                        >
                            <ArrowDown />
                        </Button>
                        <Button
                            variant="ghost"
                            size="icon"
                            className="size-7"
                            aria-label={`Remove item ${index + 1}`}
                            onClick={() => set(items.filter((_, i) => i !== index))}
                        >
                            <Trash2 />
                        </Button>
                    </div>
                    <div className="p-3">
                        <PropsForm
                            fields={field.fields ?? []}
                            values={item}
                            errors={itemErrors(index)}
                            scope={`${scope}.${index}`}
                            onChange={(next) => set(items.map((current, i) => (i === index ? next : current)))}
                        />
                    </div>
                </div>
            ))}
            <div>
                <Button variant="outline" size="sm" disabled={full} onClick={() => set([...items, {}])}>
                    <Plus />
                    Add item
                </Button>
            </div>
        </fieldset>
    );
}

function optionsFor(field: Field, tokens: Tokens) {
    switch (field.kind) {
        case 'scheme':
            return Object.keys(tokens.schemes);
        case 'gradient':
            return Object.keys(tokens.gradient);
        default:
            return field.options ?? [];
    }
}

const popularIcons = [
    'star',
    'heart',
    'check',
    'x',
    'plus',
    'minus',
    'arrow-right',
    'arrow-left',
    'arrow-up-right',
    'chevron-right',
    'sparkles',
    'zap',
    'rocket',
    'shield-check',
    'lock',
    'mail',
    'phone',
    'map-pin',
    'calendar',
    'clock',
    'search',
    'user',
    'users',
    'globe',
    'house',
    'settings',
    'bell',
    'message-circle',
    'thumbs-up',
    'award',
    'trophy',
    'gift',
    'shopping-cart',
    'credit-card',
    'truck',
    'package',
    'leaf',
    'sun',
    'moon',
    'cloud',
    'camera',
    'image',
    'play',
    'music',
    'book-open',
    'file-text',
    'download',
    'link',
    'quote',
    'lightbulb',
    'target',
    'trending-up',
    'chart-column',
    'code',
    'smile',
    'coffee',
].filter((name) => (iconNames as readonly string[]).includes(name));

const optionLabel = (name: string) => humanize(name.replace(/-/g, '_'));

function iconPreview(name: string) {
    return <DynamicIcon name={name as IconName} className="size-4" fallback={() => <span className="size-4" />} />;
}

function shapePreview(shape: string) {
    const path = shapePaths[shape as keyof typeof shapePaths];

    return path ? (
        <svg
            viewBox={path.viewBox}
            preserveAspectRatio="xMidYMid meet"
            fill="currentColor"
            className="h-8 max-h-full w-full"
        >
            <path d={path.d} />
        </svg>
    ) : null;
}
