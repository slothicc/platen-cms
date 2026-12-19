import {
    ArrowDown,
    ArrowUp,
    ChevronDown,
    CircleAlert,
    Copy,
    EllipsisVertical,
    LayoutList,
    Plus,
    Trash2,
    X,
} from 'lucide-react';
import { createContext, useContext, useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';

import { type FieldType, fieldTypes, handleFrom, newField, type SchemaField, withKeys } from './schema';

export type RelationTarget = { handle: string; name: string };

/** What a pattern's parameters can be: single values, with nothing nested or related to other records. */
const simpleTypes: FieldType[] = ['text', 'rich_text', 'number', 'boolean', 'date', 'select', 'media', 'link'];

const SimpleContext = createContext(false);

const allowed = (name: string, depth: number, simple: boolean) =>
    simple ? simpleTypes.includes(name as FieldType) : depth < 3 || (name !== 'group' && name !== 'repeater');

type BuilderProps = {
    fields: SchemaField[];
    onChange: (fields: SchemaField[]) => void;
    /** Server errors, keyed like `schema.fields.0.handle`. */
    errors: Record<string, string>;
    /** The error key prefix for these fields, such as `schema.fields`. */
    path: string;
    collections: RelationTarget[];
    depth?: number;
    /** Only the field types a pattern's parameters can have. */
    simple?: boolean;
};

/** Edits a collection's fields: add, reorder, configure and nest them in groups and repeaters. */
export function SchemaBuilder({ simple, ...props }: BuilderProps) {
    const inherited = useContext(SimpleContext);

    return (
        <SimpleContext.Provider value={simple ?? inherited}>
            <Fields {...props} />
        </SimpleContext.Provider>
    );
}

function Fields({ fields, onChange, errors, path, collections, depth = 1 }: Omit<BuilderProps, 'simple'>) {
    const simple = useContext(SimpleContext);
    const replace = (index: number, field: SchemaField) => onChange(fields.map((f, i) => (i === index ? field : f)));
    const move = (index: number, by: number) => {
        const next = [...fields];
        const [field] = next.splice(index, 1);
        if (field) {
            next.splice(index + by, 0, field);
            onChange(next);
        }
    };
    const add = (type: FieldType) => onChange([...fields, newField(type, collections)]);

    return (
        <div className="grid gap-2">
            {fields.length === 0 && depth === 1 && (
                <EmptyState
                    icon={LayoutList}
                    title="No fields yet"
                    description={
                        simple
                            ? 'Add a field for each part of the pattern that changes where it is used.'
                            : 'Every record has a title and an address. Add the fields that make this collection its own.'
                    }
                    className="py-10"
                />
            )}
            {fields.map((field, index) => (
                <FieldRow
                    key={field._key ?? index}
                    field={field}
                    path={`${path}.${index}`}
                    errors={errors}
                    collections={collections}
                    depth={depth}
                    first={index === 0}
                    last={index === fields.length - 1}
                    onChange={(next) => replace(index, next)}
                    onMove={(by) => move(index, by)}
                    onDuplicate={() =>
                        onChange([
                            ...fields.slice(0, index + 1),
                            ...withKeys([
                                { ...structuredClone(field), _key: undefined, handle: `${field.handle}_copy` },
                            ]),
                            ...fields.slice(index + 1),
                        ])
                    }
                    onRemove={() => onChange(fields.filter((_, i) => i !== index))}
                />
            ))}
            <AddField depth={depth} onAdd={add} nested={depth > 1} />
        </div>
    );
}

function FieldRow({
    field,
    path,
    errors,
    collections,
    depth,
    first,
    last,
    onChange,
    onMove,
    onDuplicate,
    onRemove,
}: {
    field: SchemaField;
    path: string;
    errors: Record<string, string>;
    collections: RelationTarget[];
    depth: number;
    first: boolean;
    last: boolean;
    onChange: (field: SchemaField) => void;
    onMove: (by: number) => void;
    onDuplicate: () => void;
    onRemove: () => void;
}) {
    const simple = useContext(SimpleContext);
    const invalid = Object.keys(errors).some((key) => key.startsWith(`${path}.`));
    const [open, setOpen] = useState(field.label === '' || invalid);
    const type = fieldTypes[field.type];
    const Icon = type.icon;
    const error = (key: string) => errors[`${path}.${key}`];
    const set = (changes: Partial<SchemaField>) => onChange({ ...field, ...changes } as SchemaField);

    return (
        <div className={cn('rounded-lg border bg-surface', invalid && 'border-destructive/60')}>
            <div className="flex items-center gap-2 py-1.5 pr-1.5 pl-3">
                <button
                    type="button"
                    onClick={() => setOpen(!open)}
                    aria-expanded={open}
                    className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-1 text-left"
                >
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                        <Icon className="size-3.5" />
                    </span>
                    <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                            <span
                                className={cn('truncate text-sm font-medium', !field.label && 'text-muted-foreground')}
                            >
                                {field.label || `Untitled ${type.label.toLowerCase()} field`}
                            </span>
                            {field.required && <Badge>Required</Badge>}
                            {invalid && <CircleAlert className="size-3.5 shrink-0 text-destructive" />}
                        </span>
                        <span className="block truncate font-mono text-[11px] text-muted-foreground">
                            {field.handle || 'no_handle'} · {type.label}
                        </span>
                    </span>
                    <ChevronDown
                        className={cn(
                            'size-4 shrink-0 text-muted-foreground transition-transform',
                            open && 'rotate-180',
                        )}
                    />
                </button>
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button
                            variant="ghost"
                            size="icon"
                            className="size-8"
                            aria-label={`Actions for ${field.label}`}
                        >
                            <EllipsisVertical />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                        <DropdownMenuItem disabled={first} onSelect={() => onMove(-1)}>
                            <ArrowUp />
                            Move up
                        </DropdownMenuItem>
                        <DropdownMenuItem disabled={last} onSelect={() => onMove(1)}>
                            <ArrowDown />
                            Move down
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={onDuplicate}>
                            <Copy />
                            Duplicate
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem destructive onSelect={onRemove}>
                            <Trash2 />
                            Remove
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>

            {open && (
                <div className="grid gap-4 border-t px-4 py-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="Label" error={error('label')}>
                            {(control) => (
                                <Input
                                    {...control}
                                    autoFocus={field.label === ''}
                                    value={field.label}
                                    maxLength={120}
                                    onChange={(event) =>
                                        set({
                                            label: event.target.value,
                                            ...(field._auto && { handle: handleFrom(event.target.value) }),
                                        })
                                    }
                                />
                            )}
                        </Field>
                        <Field label="Handle" error={error('handle')} hint="How templates and bindings refer to it.">
                            {(control) => (
                                <Input
                                    {...control}
                                    value={field.handle}
                                    maxLength={64}
                                    spellCheck={false}
                                    className="font-mono text-[13px]"
                                    onChange={(event) =>
                                        set({
                                            handle: event.target.value.toLowerCase().replace(/[\s-]+/g, '_'),
                                            _auto: false,
                                        })
                                    }
                                />
                            )}
                        </Field>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="Type">
                            {(control) => (
                                <Select
                                    {...control}
                                    value={field.type}
                                    onChange={(event) => {
                                        const replacement = newField(event.target.value as FieldType, collections);
                                        onChange({
                                            ...replacement,
                                            handle: field.handle,
                                            label: field.label,
                                            help: field.help,
                                            required: field.required,
                                            _key: field._key,
                                            _auto: field._auto,
                                        });
                                    }}
                                >
                                    {Object.entries(fieldTypes)
                                        .filter(([name]) => allowed(name, depth, simple))
                                        .map(([name, option]) => (
                                            <option key={name} value={name}>
                                                {option.label}
                                            </option>
                                        ))}
                                </Select>
                            )}
                        </Field>
                        <Field label="Help text" error={error('help')}>
                            {(control) => (
                                <Input
                                    {...control}
                                    value={field.help ?? ''}
                                    maxLength={500}
                                    placeholder="Shown under the field"
                                    onChange={(event) => set({ help: event.target.value || undefined })}
                                />
                            )}
                        </Field>
                    </div>

                    <Toggle
                        label="Required"
                        description="Records can't be saved without a value."
                        checked={field.required ?? false}
                        onChange={(required) => set({ required: required || undefined })}
                    />

                    <TypeSettings
                        field={field}
                        path={path}
                        errors={errors}
                        collections={collections}
                        depth={depth}
                        onChange={onChange}
                    />
                </div>
            )}
        </div>
    );
}

function TypeSettings({
    field,
    path,
    errors,
    collections,
    depth,
    onChange,
}: {
    field: SchemaField;
    path: string;
    errors: Record<string, string>;
    collections: RelationTarget[];
    depth: number;
    onChange: (field: SchemaField) => void;
}) {
    const simple = useContext(SimpleContext);
    const error = (key: string) => errors[`${path}.${key}`];
    const set = (changes: Record<string, unknown>) => onChange({ ...field, ...changes } as SchemaField);
    const number = (value: string) => (value === '' ? undefined : Number(value));

    switch (field.type) {
        case 'text':
            return (
                <>
                    <Toggle
                        label="Several lines"
                        description="For a short paragraph rather than a single line."
                        checked={field.multiline ?? false}
                        onChange={(multiline) => set({ multiline: multiline || undefined })}
                    />
                    <Field label="Maximum length" error={error('max_length')} className="sm:max-w-48">
                        {(control) => (
                            <Input
                                {...control}
                                type="number"
                                min={1}
                                value={field.max_length ?? ''}
                                placeholder="No limit"
                                onChange={(event) => set({ max_length: number(event.target.value) })}
                            />
                        )}
                    </Field>
                </>
            );
        case 'number':
            return (
                <>
                    <div className="grid grid-cols-2 gap-4 sm:max-w-96">
                        <Field label="Minimum" error={error('min')}>
                            {(control) => (
                                <Input
                                    {...control}
                                    type="number"
                                    step="any"
                                    value={field.min ?? ''}
                                    onChange={(event) => set({ min: number(event.target.value) })}
                                />
                            )}
                        </Field>
                        <Field label="Maximum" error={error('max')}>
                            {(control) => (
                                <Input
                                    {...control}
                                    type="number"
                                    step="any"
                                    value={field.max ?? ''}
                                    onChange={(event) => set({ max: number(event.target.value) })}
                                />
                            )}
                        </Field>
                    </div>
                    <Toggle
                        label="Whole numbers only"
                        checked={field.integer ?? false}
                        onChange={(integer) => set({ integer: integer || undefined })}
                    />
                </>
            );
        case 'date':
            return (
                <Toggle
                    label="Include a time"
                    checked={field.time ?? false}
                    onChange={(time) => set({ time: time || undefined })}
                />
            );
        case 'select':
            return (
                <>
                    <OptionsEditor
                        options={field.options}
                        path={`${path}.options`}
                        errors={errors}
                        onChange={(options) => set({ options })}
                    />
                    {!simple && (
                        <Toggle
                            label="Allow several"
                            checked={field.multiple ?? false}
                            onChange={(multiple) => set({ multiple: multiple || undefined })}
                        />
                    )}
                </>
            );
        case 'media':
            return (
                !simple && (
                    <Toggle
                        label="Allow several"
                        checked={field.multiple ?? false}
                        onChange={(multiple) => set({ multiple: multiple || undefined })}
                    />
                )
            );
        case 'relation':
            return (
                <>
                    <Field label="Collection" error={error('collection')} className="sm:max-w-72">
                        {(control) => (
                            <Select
                                {...control}
                                value={field.collection}
                                onChange={(event) => set({ collection: event.target.value })}
                            >
                                {collections.map((collection) => (
                                    <option key={collection.handle} value={collection.handle}>
                                        {collection.name}
                                    </option>
                                ))}
                            </Select>
                        )}
                    </Field>
                    <Toggle
                        label="Allow several"
                        checked={field.multiple ?? false}
                        onChange={(multiple) => set({ multiple: multiple || undefined })}
                    />
                </>
            );
        case 'repeater':
        case 'group':
            return (
                <div className="grid gap-3">
                    {field.type === 'repeater' && (
                        <div className="grid grid-cols-2 gap-4 sm:max-w-96">
                            <Field label="Fewest items" error={error('min')}>
                                {(control) => (
                                    <Input
                                        {...control}
                                        type="number"
                                        min={0}
                                        value={field.min ?? ''}
                                        onChange={(event) => set({ min: number(event.target.value) })}
                                    />
                                )}
                            </Field>
                            <Field label="Most items" error={error('max')}>
                                {(control) => (
                                    <Input
                                        {...control}
                                        type="number"
                                        min={1}
                                        value={field.max ?? ''}
                                        onChange={(event) => set({ max: number(event.target.value) })}
                                    />
                                )}
                            </Field>
                        </div>
                    )}
                    <div className="grid gap-2">
                        <p className="text-sm font-medium">
                            {field.type === 'repeater' ? 'Fields of each item' : 'Fields in this group'}
                        </p>
                        {error('fields') && <p className="text-[13px] text-destructive">{error('fields')}</p>}
                        <div className="rounded-lg bg-muted/50 p-2">
                            <SchemaBuilder
                                fields={field.fields}
                                onChange={(fields) => set({ fields })}
                                errors={errors}
                                path={`${path}.fields`}
                                collections={collections}
                                depth={depth + 1}
                            />
                        </div>
                    </div>
                </div>
            );
        default:
            return null;
    }
}

function OptionsEditor({
    options,
    path,
    errors,
    onChange,
}: {
    options: { value: string; label: string }[];
    path: string;
    errors: Record<string, string>;
    onChange: (options: { value: string; label: string }[]) => void;
}) {
    const replace = (index: number, option: { value: string; label: string }) =>
        onChange(options.map((current, i) => (i === index ? option : current)));

    return (
        <div className="grid gap-2">
            <p className="text-sm font-medium">Options</p>
            {errors[path] && <p className="text-[13px] text-destructive">{errors[path]}</p>}
            {options.map((option, index) => {
                const error = errors[`${path}.${index}.value`] ?? errors[`${path}.${index}.label`];

                return (
                    // Options have no identity of their own beyond their position...
                    // eslint-disable-next-line react/no-array-index-key
                    <div key={index} className="grid gap-1">
                        <div className="flex items-center gap-2">
                            <Input
                                aria-label={`Option ${index + 1} label`}
                                value={option.label}
                                placeholder="Label"
                                onChange={(event) => {
                                    const follows = option.value === handleFrom(option.label);
                                    replace(index, {
                                        label: event.target.value,
                                        value: follows ? handleFrom(event.target.value) : option.value,
                                    });
                                }}
                            />
                            <Input
                                aria-label={`Option ${index + 1} value`}
                                aria-invalid={Boolean(error)}
                                value={option.value}
                                placeholder="value"
                                className="font-mono text-[13px]"
                                onChange={(event) => replace(index, { ...option, value: event.target.value })}
                            />
                            <Button
                                variant="ghost"
                                size="icon"
                                aria-label={`Remove option ${index + 1}`}
                                onClick={() => onChange(options.filter((_, i) => i !== index))}
                            >
                                <X />
                            </Button>
                        </div>
                        {error && <p className="text-[13px] text-destructive">{error}</p>}
                    </div>
                );
            })}
            <div>
                <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                        const number = options.length + 1;
                        onChange([...options, { value: `option_${number}`, label: `Option ${number}` }]);
                    }}
                >
                    <Plus />
                    Add option
                </Button>
            </div>
        </div>
    );
}

function AddField({ depth, nested, onAdd }: { depth: number; nested: boolean; onAdd: (type: FieldType) => void }) {
    const simple = useContext(SimpleContext);
    const types = Object.entries(fieldTypes).filter(([name]) => allowed(name, depth, simple)) as [
        FieldType,
        (typeof fieldTypes)[FieldType],
    ][];

    return (
        <Popover>
            <PopoverTrigger asChild>
                <Button variant={nested ? 'ghost' : 'outline'} size="sm" className="justify-self-start">
                    <Plus />
                    Add field
                </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-[min(32rem,calc(100vw-2rem))] p-2">
                <div className="grid gap-1 sm:grid-cols-2">
                    {types.map(([name, type]) => (
                        <PopoverClose key={name} asChild>
                            <button
                                type="button"
                                onClick={() => onAdd(name)}
                                className="flex cursor-pointer items-start gap-3 rounded-lg p-2.5 text-left hover:bg-muted"
                            >
                                <span className="flex size-8 shrink-0 items-center justify-center rounded-md border bg-surface text-muted-foreground">
                                    <type.icon className="size-4" />
                                </span>
                                <span className="min-w-0">
                                    <span className="block text-sm font-medium">{type.label}</span>
                                    <span className="block text-[13px] text-muted-foreground">{type.description}</span>
                                </span>
                            </button>
                        </PopoverClose>
                    ))}
                </div>
            </PopoverContent>
        </Popover>
    );
}

function Toggle({
    label,
    description,
    checked,
    onChange,
}: {
    label: string;
    description?: string;
    checked: boolean;
    onChange: (checked: boolean) => void;
}) {
    return (
        <div className="flex items-start justify-between gap-4">
            <div>
                <p className="text-sm font-medium">{label}</p>
                {description && <p className="text-[13px] text-muted-foreground">{description}</p>}
            </div>
            <Switch checked={checked} onCheckedChange={onChange} aria-label={label} />
        </div>
    );
}
