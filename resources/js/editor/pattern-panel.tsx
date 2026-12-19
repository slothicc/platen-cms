import { Form, Link } from '@inertiajs/react';
import { type ReactNode, useMemo } from 'react';

import type { PatternContent } from '@/blocks/patterns';
import { recordFields } from '@/collections/record-fields';
import { SchemaBuilder } from '@/collections/schema-builder';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import type { PageDocument } from '@/types';

import { PropsForm } from './props-form';

export type PatternUse = { id: string; title: string };

type PatternPanelProps = {
    pattern: PageDocument;
    content: PatternContent;
    errors: { field: string; message: string }[];
    usedOn: PatternUse[];
    onContent: (change: (content: PatternContent) => PatternContent, key?: string) => void;
};

/** Settings for the pattern as a whole, shown when no block is selected. */
export function PatternPanel({ pattern, content, errors, usedOn, onContent }: PatternPanelProps) {
    const formFields = useMemo(() => recordFields(content.parameters), [content.parameters]);
    const problems = (prefix: string) =>
        Object.fromEntries(
            errors
                .filter(({ field }) => field.startsWith(`${prefix}.`) || field === prefix)
                .map(({ field, message }) => [field, message]),
        );
    const parameterErrors = problems('parameters');
    const defaultErrors = Object.fromEntries(
        Object.entries(problems('defaults')).map(([field, message]) => [field.replace(/^defaults\./, ''), message]),
    );
    const set = (key: 'description' | 'category', value: string) =>
        onContent(
            ({ [key]: _previous, ...rest }) => (value === '' ? rest : { ...rest, [key]: value }) as PatternContent,
            key,
        );

    return (
        <div className="divide-y">
            <Section
                title="Pattern"
                description="The name and handle are saved straight away, not as part of a version."
            >
                <Form
                    action={`/admin/patterns/${pattern.id}`}
                    method="put"
                    options={{ preserveScroll: true, preserveState: true }}
                    className="grid gap-3"
                >
                    {({ errors: formErrors, processing, isDirty }) => (
                        <>
                            <Field label="Name" error={formErrors.title}>
                                {(control) => <Input {...control} name="title" defaultValue={pattern.title} required />}
                            </Field>
                            <Field label="Handle" error={formErrors.slug}>
                                {(control) => (
                                    <Input
                                        {...control}
                                        name="slug"
                                        defaultValue={pattern.slug ?? ''}
                                        required
                                        spellCheck={false}
                                        className="font-mono text-[13px]"
                                    />
                                )}
                            </Field>
                            <Button
                                type="submit"
                                size="sm"
                                variant="outline"
                                disabled={processing || !isDirty}
                                className="justify-self-start"
                            >
                                Save name and handle
                            </Button>
                        </>
                    )}
                </Form>
            </Section>

            <Section title="Library" description="How the pattern is found when someone adds it to a page.">
                <div className="grid gap-3">
                    <Field
                        label="Category"
                        error={problems('category').category}
                        hint="Patterns are grouped by it, such as Hero."
                    >
                        {(control) => (
                            <Input
                                {...control}
                                value={content.category ?? ''}
                                maxLength={60}
                                onChange={(event) => set('category', event.target.value)}
                            />
                        )}
                    </Field>
                    <Field label="Description" error={problems('description').description}>
                        {(control) => (
                            <Input
                                {...control}
                                value={content.description ?? ''}
                                maxLength={500}
                                onChange={(event) => set('description', event.target.value)}
                            />
                        )}
                    </Field>
                </div>
            </Section>

            <Section
                title="Parameters"
                description="The parts that change each time the pattern is used. Select a block, then use a parameter for one of its settings."
            >
                <SchemaBuilder
                    simple
                    fields={content.parameters}
                    onChange={(parameters) => onContent((current) => ({ ...current, parameters }))}
                    errors={parameterErrors}
                    path="parameters"
                    collections={[]}
                />
            </Section>

            {formFields.length > 0 && (
                <Section
                    title="Defaults"
                    description="What each parameter shows until a page gives it a value. The preview uses them."
                >
                    <PropsForm
                        fields={formFields}
                        values={content.defaults}
                        errors={defaultErrors}
                        scope="defaults"
                        onChange={(defaults, key) => onContent((current) => ({ ...current, defaults }), key)}
                    />
                </Section>
            )}

            <Section title="Used on" description="Pages that show this pattern.">
                {usedOn.length === 0 ? (
                    <p className="text-[13px] text-muted-foreground">No page uses it yet.</p>
                ) : (
                    <ul className="grid gap-1.5 text-sm">
                        {usedOn.map((page) => (
                            <li key={page.id}>
                                <Link
                                    href={`/admin/pages/${page.id}`}
                                    className="font-medium underline-offset-2 hover:underline"
                                >
                                    {page.title}
                                </Link>
                            </li>
                        ))}
                    </ul>
                )}
            </Section>
        </div>
    );
}

function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
    return (
        <section className="p-4">
            <h2 className="text-sm font-semibold">{title}</h2>
            {description && <p className="mt-0.5 text-[13px] text-muted-foreground">{description}</p>}
            <div className="mt-3">{children}</div>
        </section>
    );
}
