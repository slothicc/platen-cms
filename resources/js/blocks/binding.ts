/**
 * Data binding: a prop can show a value of the document's own record instead of a typed one, with
 * `{ "$bind": "record.field" }`. On a page, the record is the page itself: its title, address and the
 * fields the Pages collection gives it. The rules here mirror the Rust validator.
 */

export type BoundValue = { $bind: string };

/** A collection field, as the schema describes it. */
export type DataField = {
    handle: string;
    label: string;
    type: string;
    multiple?: boolean;
    collection?: string;
    options?: { value: string; label: string }[];
    fields?: DataField[];
};

/** The record bound props read from. */
export type DataRecord = {
    title: string;
    slug: string | null;
    url: string | null;
    fields: Record<string, unknown>;
};

/** What every record has besides its fields. */
export const recordProperties = [
    { handle: 'title', label: 'Title' },
    { handle: 'slug', label: 'Address' },
    { handle: 'url', label: 'Link' },
] as const;

export function isBound(value: unknown): value is BoundValue {
    return typeof value === 'object' && value !== null && typeof (value as BoundValue).$bind === 'string';
}

/** A page as the record its bound props read from. */
export function pageRecord(page: { title: string; slug: string }, content: unknown): DataRecord {
    const fields = (content as { fields?: unknown } | null)?.fields;

    return {
        title: page.title,
        slug: page.slug,
        url: `/${page.slug}`,
        fields: typeof fields === 'object' && fields !== null ? (fields as Record<string, unknown>) : {},
    };
}

/** A record's value at a `record.…` path, or `undefined` when it has none. */
export function lookup(record: DataRecord, path: string): unknown {
    const [, first, ...rest] = path.split('.');
    if (rest.length === 0 && (first === 'title' || first === 'slug' || first === 'url')) {
        return record[first] ?? undefined;
    }

    let value: unknown = record.fields;
    for (const key of [first, ...rest]) {
        if (typeof value !== 'object' || value === null || Array.isArray(value) || key === undefined) {
            return undefined;
        }
        value = (value as Record<string, unknown>)[key];
    }

    return value ?? undefined;
}

/** The label of the field a `record.…` path names, such as "Job title". */
export function fieldLabel(fields: DataField[] | undefined, path: string) {
    const [, ...handles] = path.split('.');
    const own = recordProperties.find((property) => handles.length === 1 && property.handle === handles[0]);
    if (own) {
        return own.label;
    }

    let current = fields;
    let label = handles.at(-1) ?? path;
    for (const handle of handles) {
        const field = current?.find((candidate) => candidate.handle === handle);
        label = field?.label ?? handle;
        current = field?.fields;
    }

    return label;
}
