import { type DataField, recordProperties } from '@/blocks/binding';

import type { Field } from './fields';

/** Record values each kind of prop can show. Others would fail the prop's schema. */
const compatible: Partial<Record<Field['kind'], { types: string[]; own: string[] }>> = {
    text: { types: ['text', 'date', 'select'], own: ['title', 'slug', 'url'] },
    textarea: { types: ['text'], own: ['title'] },
    richtext: { types: ['rich_text'], own: [] },
    link: { types: ['link'], own: ['url'] },
    media: { types: ['media'], own: [] },
    number: { types: ['number'], own: [] },
    icon: { types: ['text', 'select'], own: [] },
    shape: { types: ['text', 'select'], own: [] },
};

export type BindOption = { path: string; label: string };

/** The record values a prop of this kind can bind to, as `record.…` paths, including fields in groups. */
export function bindOptions(fields: DataField[], kind: Field['kind']): BindOption[] {
    const fits = compatible[kind];
    if (!fits) {
        return [];
    }

    const options: BindOption[] = recordProperties
        .filter((property) => fits.own.includes(property.handle))
        .map((property) => ({ path: `record.${property.handle}`, label: property.label }));

    const visit = (nested: DataField[], path: string, label: string) => {
        for (const field of nested) {
            if (field.type === 'group') {
                visit(field.fields ?? [], `${path}.${field.handle}`, `${label}${field.label} › `);
            } else if (fits.types.includes(field.type) && !field.multiple) {
                options.push({ path: `${path}.${field.handle}`, label: `${label}${field.label}` });
            }
        }
    };
    visit(fields, 'record', '');

    return options;
}

/** Whether props of this kind can bind to record values at all. */
export function bindable(kind: Field['kind']) {
    return kind in compatible;
}
