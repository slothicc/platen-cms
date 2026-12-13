import { Form } from '@inertiajs/react';
import type { ReactNode } from 'react';

import { pageMeta, templates } from '@/blocks/page';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import type { PageDocument } from '@/types';

import { fieldProblems, fieldsFor } from './fields';
import { PropsForm } from './props-form';
import type { PageContent } from './tree';

type PagePanelProps = {
    page: PageDocument;
    content: PageContent;
    design: boolean;
    errors: { field: string; message: string }[];
    onTemplate: (template: string) => void;
    onMeta: (meta: Record<string, unknown>, key: string) => void;
};

/** Settings for the page as a whole, shown when no block is selected. */
export function PagePanel({ page, content, design, errors, onTemplate, onMeta }: PagePanelProps) {
    const metaErrors = { ...fieldProblems(pageMeta, content.meta) };
    for (const { field, message } of errors) {
        if (field.startsWith('meta.')) {
            metaErrors[field.slice('meta.'.length)] = message;
        }
    }
    const templateError = errors.find((error) => error.field === 'template')?.message;

    return (
        <div className="divide-y">
            <Section
                title="Page"
                description="The title and address are saved straight away, not as part of a version."
            >
                <Form
                    action={`/admin/pages/${page.id}`}
                    method="put"
                    options={{ preserveScroll: true, preserveState: true }}
                    className="grid gap-3"
                >
                    {({ errors: formErrors, processing, isDirty }) => (
                        <>
                            <Field label="Title" error={formErrors.title}>
                                {(control) => <Input {...control} name="title" defaultValue={page.title} required />}
                            </Field>
                            <Field label="Address" error={formErrors.slug}>
                                {(control) => (
                                    <div className="flex items-center rounded-lg border border-input bg-muted/50 shadow-xs focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/20">
                                        <span className="pl-3 font-mono text-[13px] text-muted-foreground">/</span>
                                        <input
                                            {...control}
                                            name="slug"
                                            defaultValue={page.slug}
                                            required
                                            spellCheck={false}
                                            className="h-9 min-w-0 flex-1 bg-transparent pr-3 pl-0.5 font-mono text-[13px] outline-none"
                                        />
                                    </div>
                                )}
                            </Field>
                            <Button
                                type="submit"
                                size="sm"
                                variant="outline"
                                disabled={processing || !isDirty}
                                className="justify-self-start"
                            >
                                Save title and address
                            </Button>
                        </>
                    )}
                </Form>
            </Section>

            <Section title="Template" description="The frame around the page's blocks.">
                <Field label="Template" error={templateError}>
                    {(control) => (
                        <Select
                            {...control}
                            value={content.template}
                            disabled={!design}
                            onChange={(event) => onTemplate(event.target.value)}
                        >
                            {Object.entries(templates).map(([name, template]) => (
                                <option key={name} value={name}>
                                    {template.label}
                                </option>
                            ))}
                        </Select>
                    )}
                </Field>
                <p className="mt-1.5 text-[13px] text-muted-foreground">
                    {templates[content.template as keyof typeof templates]?.description}
                </p>
            </Section>

            <Section title="Search and sharing">
                <PropsForm
                    fields={fieldsFor(pageMeta)}
                    values={content.meta}
                    errors={metaErrors}
                    scope="meta"
                    onChange={onMeta}
                />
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
