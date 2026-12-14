/**
 * Data binding: a `repeat` block's `binding` picks records from a collection, and props inside it read
 * record values with `{ "$bind": "record.field" }`. The rules here mirror the Rust validator.
 */

export type Binding = {
    /** `collection:{handle}`. */
    source: string;
    /** Records whose field equals the value, or whose list of values includes it. */
    filter?: Record<string, string | number | boolean>;
    /** A field handle, or `-handle` for descending order. */
    sort?: string;
    limit?: number;
};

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

export type DataRecord = {
    id: string;
    title: string;
    slug: string | null;
    url: string | null;
    fields: Record<string, unknown>;
};

export type CollectionData = {
    collection: { handle: string; name: string; singularName: string; fields: DataField[] };
    records: DataRecord[];
};

/** The collections a preview has loaded, by handle. */
export type BindingData = Record<string, CollectionData | undefined>;

export const maxLimit = 100;

/** What every record has besides its fields. */
export const recordProperties = [
    { handle: 'title', label: 'Title' },
    { handle: 'slug', label: 'Address' },
    { handle: 'url', label: 'Link' },
] as const;

export function isBound(value: unknown): value is BoundValue {
    return typeof value === 'object' && value !== null && typeof (value as BoundValue).$bind === 'string';
}

export function sourceHandle(source: string | undefined) {
    const handle = source?.startsWith('collection:') ? source.slice('collection:'.length) : '';
    return /^[a-z][a-z0-9_]{0,63}$/.test(handle) ? handle : null;
}

/** The collections a block tree binds to. */
export function boundHandles(blocks: unknown): string[] {
    const handles = new Set<string>();
    const visit = (nodes: unknown) => {
        for (const node of Array.isArray(nodes) ? nodes : []) {
            const handle = sourceHandle((node as { binding?: Binding }).binding?.source);
            if (handle) {
                handles.add(handle);
            }
            visit((node as { children?: unknown }).children);
        }
    };
    visit(blocks);

    return [...handles].sort();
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

/** The label of the field a `record.…` path names, such as "Job title", for placeholders. */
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

function compare(a: unknown, b: unknown) {
    if (a === undefined || a === null) {
        return b === undefined || b === null ? 0 : 1;
    }
    if (b === undefined || b === null) {
        return -1;
    }
    if (typeof a === 'number' && typeof b === 'number') {
        return a - b;
    }

    const text = (value: unknown) => (typeof value === 'object' ? JSON.stringify(value) : String(value as string));

    return text(a).localeCompare(text(b), undefined, { numeric: true, sensitivity: 'base' });
}

/** The records a binding shows, in order: filtered, sorted and limited. */
export function selectRecords(records: DataRecord[], binding: Binding): DataRecord[] {
    const matches = records.filter((record) =>
        Object.entries(binding.filter ?? {}).every(([field, wanted]) => {
            const value = lookup(record, `record.${field}`);
            return Array.isArray(value) ? value.includes(wanted) : value === wanted;
        }),
    );

    if (binding.sort) {
        const descending = binding.sort.startsWith('-');
        const field = `record.${binding.sort.replace(/^-/, '')}`;
        matches.sort((a, b) => {
            const order = compare(lookup(a, field), lookup(b, field));
            // Missing values go last whichever way the rest are sorted.
            const missing = lookup(a, field) === undefined || lookup(b, field) === undefined;
            return descending && !missing ? -order : order;
        });
    }

    return matches.slice(0, Math.min(binding.limit ?? maxLimit, maxLimit));
}
