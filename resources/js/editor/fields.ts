import { z } from 'zod';

import type { BlockDefinition, Widget } from '../blocks/define.ts';

/** A control in a generated props form, derived from the props' JSON Schema. */
export type Field = {
    name: string;
    label: string;
    description?: string;
    required: boolean;
    nullable: boolean;
    kind:
        | 'text'
        | 'textarea'
        | 'number'
        | 'boolean'
        | 'select'
        | 'multiselect'
        | 'date'
        | 'datetime'
        | 'relation'
        | 'repeater'
        | 'json'
        | 'object'
        | Widget
        | 'unsupported';
    options?: string[];
    /** Labelled options, for choices whose values aren't fit to show. */
    choices?: { value: string; label: string }[];
    /** For relations: the collection the records come from, and whether several may be chosen. */
    collection?: string;
    multiple?: boolean;
    min?: number;
    max?: number;
    integer?: boolean;
    maxLength?: number;
    fields?: Field[];
};

type JsonSchema = {
    type?: string | string[];
    title?: string;
    description?: string;
    widget?: Widget;
    enum?: unknown[];
    anyOf?: JsonSchema[];
    properties?: Record<string, JsonSchema>;
    required?: string[];
    minimum?: number;
    maximum?: number;
    maxLength?: number;
};

export function humanize(name: string) {
    const words = name
        .replace(/_id$/, '')
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .replace(/_/g, ' ')
        .toLowerCase();

    return words.charAt(0).toUpperCase() + words.slice(1);
}

function toField(name: string, schema: JsonSchema, required: boolean): Field {
    const variants = schema.anyOf ?? [schema];
    const nullable = variants.some((variant) => variant.type === 'null');
    const value = variants.find((variant) => variant.type !== 'null') ?? schema;
    const base = {
        name,
        label: schema.title ?? value.title ?? humanize(name),
        description: schema.description ?? value.description,
        required,
        nullable,
    };
    const widget = schema.widget ?? value.widget;

    if (widget) {
        return { ...base, kind: widget, options: value.enum?.map(String), maxLength: value.maxLength };
    }

    if (value.enum) {
        return { ...base, kind: 'select', options: value.enum.map(String) };
    }

    switch (value.type) {
        case 'string':
            return { ...base, kind: 'text', maxLength: value.maxLength };
        case 'integer':
        case 'number':
            return {
                ...base,
                kind: 'number',
                integer: value.type === 'integer',
                min: value.minimum !== undefined && Math.abs(value.minimum) < 1e15 ? value.minimum : undefined,
                max: value.maximum !== undefined && Math.abs(value.maximum) < 1e15 ? value.maximum : undefined,
            };
        case 'boolean':
            return { ...base, kind: 'boolean' };
        case 'object':
            return { ...base, kind: 'object', fields: fieldsOf(value) };
        default:
            return { ...base, kind: 'unsupported' };
    }
}

function fieldsOf(schema: JsonSchema): Field[] {
    const required = new Set(schema.required ?? []);

    return Object.entries(schema.properties ?? {}).map(([name, property]) =>
        toField(name, property, required.has(name)),
    );
}

const cache = new WeakMap<z.ZodType, Field[]>();

/** The form fields for a zod object schema, such as a block's props or the page meta. */
export function fieldsFor(schema: z.ZodType): Field[] {
    let fields = cache.get(schema);
    if (!fields) {
        fields = fieldsOf(z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' }) as JsonSchema);
        cache.set(schema, fields);
    }

    return fields;
}

export function blockFields(definition: BlockDefinition) {
    return fieldsFor(definition.props);
}

/** Zod problems with a props object, keyed by top-level field name. */
export function fieldProblems(schema: z.ZodType, value: unknown): Record<string, string> {
    const result = schema.safeParse(value);
    const problems: Record<string, string> = {};

    if (!result.success) {
        for (const issue of result.error.issues) {
            problems[String(issue.path[0] ?? '')] ??= issue.message;
        }
    }

    return problems;
}
