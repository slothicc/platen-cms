import type { Field } from '../editor/fields.ts';
import type { SchemaField } from './schema.ts';

/** The props-form fields for a collection schema, so records are edited with the same controls as blocks. */
export function recordFields(fields: SchemaField[]): Field[] {
    return fields.map((field) => {
        const base = {
            name: field.handle,
            label: field.label,
            description: field.help,
            required: field.required ?? false,
            nullable: false,
        };

        switch (field.type) {
            case 'text':
                return { ...base, kind: field.multiline ? 'textarea' : 'text', maxLength: field.max_length };
            case 'rich_text':
                return { ...base, kind: 'richtext' };
            case 'number':
                return { ...base, kind: 'number', min: field.min, max: field.max, integer: field.integer };
            case 'boolean':
                return { ...base, kind: 'boolean' };
            case 'date':
                return { ...base, kind: field.time ? 'datetime' : 'date' };
            case 'select':
                return { ...base, kind: field.multiple ? 'multiselect' : 'select', choices: field.options };
            case 'media':
                return { ...base, kind: 'media', multiple: field.multiple };
            case 'relation':
                return { ...base, kind: 'relation', collection: field.collection, multiple: field.multiple };
            case 'repeater':
                return {
                    ...base,
                    kind: 'repeater',
                    min: field.min,
                    max: field.max,
                    fields: recordFields(field.fields),
                };
            case 'group':
                return { ...base, kind: 'object', fields: recordFields(field.fields) };
            case 'link':
                return { ...base, kind: 'link' };
            case 'json':
                return { ...base, kind: 'json' };
        }
    });
}

/** Keeps only values for fields the schema still has, so a record saves after a field is removed. */
export function knownValues(fields: SchemaField[], values: Record<string, unknown>) {
    return Object.fromEntries(
        fields
            .filter((field) => values[field.handle] !== undefined)
            .map((field) => [field.handle, values[field.handle]]),
    );
}
