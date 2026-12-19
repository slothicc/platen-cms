import type { SchemaField } from '@/collections/schema';

import type { Field } from './fields';

/** The parameter types a prop of each kind can take its value from. Others would fail the prop's schema. */
const compatible: Partial<Record<Field['kind'], string[]>> = {
    text: ['text', 'select', 'date'],
    textarea: ['text'],
    richtext: ['rich_text'],
    link: ['link'],
    media: ['media'],
    number: ['number'],
    boolean: ['boolean'],
    date: ['date'],
    select: ['select'],
};

/** The parameters a prop of this kind can show. */
export function paramOptions(parameters: SchemaField[], kind: Field['kind']) {
    const types = compatible[kind] ?? [];

    return parameters.filter((parameter) => parameter.handle !== '' && types.includes(parameter.type));
}
