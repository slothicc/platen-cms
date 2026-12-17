import { useForm } from '@inertiajs/react';
import { DynamicIcon, type IconName, iconNames } from 'lucide-react/dynamic';
import type { ReactNode } from 'react';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { VisualPicker } from '@/editor/visual-picker';
import { humanize } from '@/editor/fields';

import { type RelationTarget, SchemaBuilder } from './schema-builder';
import { handleFrom, pagesHandle, type SchemaField, withKeys, withoutKeys } from './schema';

export type CollectionValues = {
    name: string;
    singular_name: string;
    handle: string;
    icon: string | null;
    route_pattern: string | null;
    schema: { fields: SchemaField[] };
};

type CollectionFormProps = {
    initial: CollectionValues;
    /** Handles can't change once records and bindings refer to them. */
    editableHandle: boolean;
    collections: RelationTarget[];
    action: { method: 'post' | 'put'; url: string };
    /** Renders the page header, given the submit control's state. */
    header: (form: { processing: boolean; isDirty: boolean; submit: () => void }) => ReactNode;
};

const icons = [
    'library',
    'newspaper',
    'users',
    'briefcase',
    'calendar',
    'tag',
    'folder',
    'star',
    'book-open',
    'shopping-bag',
    'map-pin',
    'quote',
    'image',
    'megaphone',
    'graduation-cap',
    'heart',
].filter((name) => (iconNames as readonly string[]).includes(name));

export function CollectionForm({ initial, editableHandle, collections, action, header }: CollectionFormProps) {
    // Inertia's form types can't follow the recursive field type, so the schema is held loosely...
    const form = useForm<Omit<CollectionValues, 'schema'> & { schema: { fields: object[] } }>({
        ...initial,
        schema: { fields: withKeys(initial.schema.fields) },
    });
    const errors = form.errors as Record<string, string>;
    const targets =
        editableHandle && form.data.handle
            ? [...collections, { handle: form.data.handle, name: form.data.name || 'This collection' }]
            : collections;

    form.transform((data) => ({
        ...data,
        icon: data.icon || null,
        route_pattern: data.route_pattern || null,
        schema: { fields: withoutKeys(data.schema.fields as SchemaField[]) },
    }));

    const submit = () => form[action.method](action.url, { preserveScroll: true });

    return (
        <form
            onSubmit={(event) => {
                event.preventDefault();
                submit();
            }}
        >
            {header({ processing: form.processing, isDirty: form.isDirty, submit })}

            <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
                <Card>
                    <CardHeader>
                        <CardTitle>Fields</CardTitle>
                        <CardDescription>
                            What each record holds, besides its title and address. Editors fill these in for every
                            record.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="pt-0">
                        {errors.schema && <p className="mb-3 text-[13px] text-destructive">{errors.schema}</p>}
                        <SchemaBuilder
                            fields={form.data.schema.fields as SchemaField[]}
                            onChange={(fields) => form.setData('schema', { fields })}
                            errors={errors}
                            path="schema.fields"
                            collections={targets}
                        />
                    </CardContent>
                </Card>

                <Card className="lg:sticky lg:top-6">
                    <CardHeader>
                        <CardTitle>Settings</CardTitle>
                    </CardHeader>
                    <CardContent className="grid gap-4 pt-0">
                        <Field label="Name" error={errors.name} hint="Plural, as shown in the navigation.">
                            {(control) => (
                                <Input
                                    {...control}
                                    value={form.data.name}
                                    placeholder="Team members"
                                    maxLength={80}
                                    autoFocus={editableHandle}
                                    onChange={(event) => {
                                        const name = event.target.value;
                                        form.setData((data) => ({
                                            ...data,
                                            name,
                                            ...(editableHandle &&
                                                data.handle === handleFrom(data.name) && { handle: handleFrom(name) }),
                                        }));
                                    }}
                                />
                            )}
                        </Field>
                        <Field label="Singular name" error={errors.singular_name} hint="Used in “New team member”.">
                            {(control) => (
                                <Input
                                    {...control}
                                    value={form.data.singular_name}
                                    placeholder="Team member"
                                    maxLength={80}
                                    onChange={(event) => form.setData('singular_name', event.target.value)}
                                />
                            )}
                        </Field>
                        <Field
                            label="Handle"
                            error={errors.handle}
                            hint={
                                editableHandle
                                    ? 'How bindings refer to it. It can’t be changed later.'
                                    : 'How bindings refer to it.'
                            }
                        >
                            {(control) => (
                                <Input
                                    {...control}
                                    value={form.data.handle}
                                    readOnly={!editableHandle}
                                    maxLength={40}
                                    spellCheck={false}
                                    className="font-mono text-[13px]"
                                    onChange={(event) =>
                                        form.setData('handle', event.target.value.toLowerCase().replace(/[\s-]+/g, '_'))
                                    }
                                />
                            )}
                        </Field>
                        <Field label="Icon" error={errors.icon}>
                            {(control) => (
                                <VisualPicker
                                    control={control}
                                    value={form.data.icon ?? ''}
                                    options={iconNames}
                                    featured={icons}
                                    label={(name) => humanize(name.replace(/-/g, '_'))}
                                    preview={(name) => <DynamicIcon name={name as IconName} className="size-4" />}
                                    onChange={(icon) => form.setData('icon', icon)}
                                    columns={8}
                                    searchLabel="Search icons"
                                />
                            )}
                        </Field>
                        {/* Each page has its own address. */}
                        {form.data.handle !== pagesHandle && (
                            <Field
                                label="Record address"
                                error={errors.route_pattern}
                                hint="Optional. Gives each record its own page, such as /team/{slug}."
                            >
                                {(control) => (
                                    <Input
                                        {...control}
                                        value={form.data.route_pattern ?? ''}
                                        placeholder="/team/{slug}"
                                        spellCheck={false}
                                        className="font-mono text-[13px]"
                                        onChange={(event) => form.setData('route_pattern', event.target.value)}
                                    />
                                )}
                            </Field>
                        )}
                    </CardContent>
                </Card>
            </div>
        </form>
    );
}
