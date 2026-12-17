import { usePage } from '@inertiajs/react';
import { Plus, X } from 'lucide-react';

import { type Binding, type DataField, maxLimit, selectRecords, sourceHandle } from '@/blocks/binding';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { bindingDataFailed, useBindingData } from '@/lib/binding-data';
import type { SharedProps } from '@/types';

type FilterValue = string | number | boolean;

const sortable = ['text', 'number', 'date', 'select', 'boolean'];
const filterable = ['text', 'number', 'select', 'boolean', 'relation'];

/** Picks the records a repeat shows: which collection, which of its records, in what order, how many. */
export function BindingForm({
    binding,
    editable,
    error,
    onChange,
}: {
    binding: Binding | undefined;
    editable: boolean;
    error?: string;
    onChange: (binding: Binding | undefined) => void;
}) {
    const { navCollections: collections } = usePage<SharedProps>().props;
    const handle = sourceHandle(binding?.source);
    const data = useBindingData(handle ? [handle] : [])[handle ?? ''];
    const fields = data?.collection.fields ?? [];
    const name = collections.find((collection) => collection.handle === handle)?.name ?? handle;

    const update = (changes: Partial<Binding>) => {
        if (!binding) {
            return;
        }
        const next: Binding = { ...binding, ...changes };
        for (const key of ['filter', 'sort', 'limit'] as const) {
            const value = next[key];
            if (value === undefined || (typeof value === 'object' && Object.keys(value).length === 0)) {
                delete next[key];
            }
        }
        onChange(next);
    };

    const shown = data && binding ? selectRecords(data.records, binding).length : null;
    const summary =
        shown === null
            ? handle && bindingDataFailed(handle)
                ? `${name} couldn't be loaded.`
                : null
            : `Shows ${shown} of ${data?.records.length} ${name?.toLowerCase()} here.`;

    if (!editable) {
        return (
            <p className="text-[13px] text-muted-foreground">
                {handle ? `Repeats for each record in ${name}. ${summary ?? ''}` : 'Not showing any records yet.'}
            </p>
        );
    }

    const sortField = binding?.sort?.replace(/^-/, '') ?? '';
    const filters = Object.entries(binding?.filter ?? {});
    const unfiltered = fields.filter(
        (field) => filterable.includes(field.type) && !(field.handle in (binding?.filter ?? {})),
    );

    return (
        <div className="grid gap-4 border-b pb-4">
            <Field
                label="Records from"
                error={error}
                hint={handle ? (summary ?? 'Loading records…') : 'Its blocks repeat once for each record.'}
            >
                {(control) => (
                    <Select
                        {...control}
                        value={handle ?? ''}
                        onChange={(event) =>
                            onChange(event.target.value ? { source: `collection:${event.target.value}` } : undefined)
                        }
                    >
                        <option value="">Choose a collection…</option>
                        {collections.map((collection) => (
                            <option key={collection.handle} value={collection.handle}>
                                {collection.name}
                            </option>
                        ))}
                    </Select>
                )}
            </Field>

            {handle && (
                <>
                    <div className="grid grid-cols-2 gap-3">
                        <Field label="Sort by">
                            {(control) => (
                                <Select
                                    {...control}
                                    value={sortField}
                                    onChange={(event) =>
                                        update({
                                            sort: event.target.value
                                                ? `${binding?.sort?.startsWith('-') ? '-' : ''}${event.target.value}`
                                                : undefined,
                                        })
                                    }
                                >
                                    <option value="">Default</option>
                                    <option value="title">Title</option>
                                    {fields
                                        .filter((field) => sortable.includes(field.type) && !field.multiple)
                                        .map((field) => (
                                            <option key={field.handle} value={field.handle}>
                                                {field.label}
                                            </option>
                                        ))}
                                </Select>
                            )}
                        </Field>
                        <Field label="Order">
                            {(control) => (
                                <Select
                                    {...control}
                                    value={binding?.sort?.startsWith('-') ? 'desc' : 'asc'}
                                    disabled={!sortField}
                                    onChange={(event) =>
                                        update({ sort: `${event.target.value === 'desc' ? '-' : ''}${sortField}` })
                                    }
                                >
                                    <option value="asc">Ascending</option>
                                    <option value="desc">Descending</option>
                                </Select>
                            )}
                        </Field>
                    </div>

                    <Field label="Show at most" hint={`Up to ${maxLimit}.`}>
                        {(control) => (
                            <Input
                                {...control}
                                type="number"
                                min={1}
                                max={maxLimit}
                                placeholder="All"
                                value={binding?.limit ?? ''}
                                onChange={(event) => {
                                    const limit = Math.round(Number(event.target.value));
                                    update({
                                        limit:
                                            event.target.value === ''
                                                ? undefined
                                                : Math.min(Math.max(limit, 1), maxLimit),
                                    });
                                }}
                            />
                        )}
                    </Field>

                    <div className="grid gap-2">
                        <p className="text-sm font-medium">Only show records where</p>
                        {filters.length === 0 && (
                            <p className="text-[13px] text-muted-foreground">Every record shows.</p>
                        )}
                        {filters.map(([key, value]) => (
                            <FilterRow
                                key={key}
                                field={fields.find((field) => field.handle === key)}
                                name={key}
                                value={value}
                                onChange={(next) => update({ filter: { ...binding?.filter, [key]: next } })}
                                onRemove={() => {
                                    const { [key]: _removed, ...rest } = binding?.filter ?? {};
                                    update({ filter: rest });
                                }}
                            />
                        ))}
                        {unfiltered.length > 0 && (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="justify-self-start"
                                onClick={() => {
                                    const [field] = unfiltered;
                                    if (field) {
                                        update({ filter: { ...binding?.filter, [field.handle]: initialValue(field) } });
                                    }
                                }}
                            >
                                <Plus />
                                Add a condition
                            </Button>
                        )}
                    </div>
                </>
            )}
        </div>
    );
}

function initialValue(field: DataField): FilterValue {
    switch (field.type) {
        case 'boolean':
            return true;
        case 'number':
            return 0;
        case 'select':
            return field.options?.[0]?.value ?? '';
        default:
            return '';
    }
}

function FilterRow({
    field,
    name,
    value,
    onChange,
    onRemove,
}: {
    field: DataField | undefined;
    name: string;
    value: FilterValue;
    onChange: (value: FilterValue) => void;
    onRemove: () => void;
}) {
    const related = useBindingData(field?.type === 'relation' && field.collection ? [field.collection] : []);
    const records = field?.collection ? related[field.collection]?.records : undefined;
    const label = `${field?.label ?? name} is`;

    const input = () => {
        switch (field?.type) {
            case 'boolean':
                return (
                    <Select
                        aria-label={label}
                        value={String(value)}
                        onChange={(event) => onChange(event.target.value === 'true')}
                    >
                        <option value="true">Yes</option>
                        <option value="false">No</option>
                    </Select>
                );
            case 'select':
                return (
                    <Select aria-label={label} value={String(value)} onChange={(event) => onChange(event.target.value)}>
                        {field.options?.map((option) => (
                            <option key={option.value} value={option.value}>
                                {option.label}
                            </option>
                        ))}
                    </Select>
                );
            case 'relation':
                return (
                    <Select aria-label={label} value={String(value)} onChange={(event) => onChange(event.target.value)}>
                        <option value="">Choose…</option>
                        {records?.map((record) => (
                            <option key={record.id} value={record.id}>
                                {record.title}
                            </option>
                        ))}
                    </Select>
                );
            case 'number':
                return (
                    <Input
                        aria-label={label}
                        type="number"
                        value={String(value)}
                        onChange={(event) => onChange(Number(event.target.value))}
                    />
                );
            default:
                return (
                    <Input
                        aria-label={label}
                        value={String(value)}
                        onChange={(event) => onChange(event.target.value)}
                    />
                );
        }
    };

    return (
        <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto] items-center gap-2">
            <span className="truncate text-[13px] text-muted-foreground">{label}</span>
            {input()}
            <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Remove the ${field?.label ?? name} condition`}
                onClick={onRemove}
            >
                <X />
            </Button>
        </div>
    );
}
