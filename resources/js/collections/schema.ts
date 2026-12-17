import {
    Braces,
    Calendar,
    Hash,
    Image,
    Link2,
    ListChecks,
    type LucideIcon,
    Network,
    Pilcrow,
    Rows3,
    ToggleRight,
    Type,
    FolderTree,
} from 'lucide-react';

/** The field types a collection schema can use. Mirrors `FieldKind` in `src/collections/mod.rs`. */
export type SchemaField = {
    handle: string;
    label: string;
    help?: string;
    required?: boolean;
    /** Editor-only: a stable key for React, and whether the handle still follows the label. Never saved. */
    _key?: string;
    _auto?: boolean;
} & FieldSettings;

export type FieldSettings =
    | { type: 'text'; multiline?: boolean; max_length?: number }
    | { type: 'rich_text' }
    | { type: 'number'; min?: number; max?: number; integer?: boolean }
    | { type: 'boolean' }
    | { type: 'date'; time?: boolean }
    | { type: 'select'; options: { value: string; label: string }[]; multiple?: boolean }
    | { type: 'media'; multiple?: boolean }
    | { type: 'relation'; collection: string; multiple?: boolean }
    | { type: 'repeater'; fields: SchemaField[]; min?: number; max?: number }
    | { type: 'group'; fields: SchemaField[] }
    | { type: 'link' }
    | { type: 'json' };

export type FieldType = FieldSettings['type'];
export type CollectionSchema = { fields: SchemaField[] };

/** The built-in collection that holds the fields every page has. Pages are edited in the page editor. */
export const pagesHandle = 'pages';

/** Where a collection's records are listed. */
export function recordsUrl(handle: string) {
    return handle === pagesHandle ? '/admin/pages' : `/admin/collections/${handle}/records`;
}

export const fieldTypes: Record<FieldType, { label: string; description: string; icon: LucideIcon }> = {
    text: { label: 'Text', description: 'A name, a headline or a short paragraph.', icon: Type },
    rich_text: { label: 'Rich text', description: 'Formatted paragraphs, lists and links.', icon: Pilcrow },
    number: { label: 'Number', description: 'A price, a quantity or a rating.', icon: Hash },
    boolean: { label: 'Yes / no', description: 'A switch, such as "Featured".', icon: ToggleRight },
    date: { label: 'Date', description: 'A day, optionally with a time.', icon: Calendar },
    select: { label: 'Choice', description: 'One or more options from a fixed list.', icon: ListChecks },
    media: { label: 'Media', description: 'Images or videos from the media library.', icon: Image },
    relation: { label: 'Relation', description: 'Records from another collection.', icon: Network },
    link: { label: 'Link', description: 'A page on the site or a web address.', icon: Link2 },
    group: { label: 'Group', description: 'Fields kept together, such as an address.', icon: FolderTree },
    repeater: { label: 'Repeater', description: 'A list of items with the same fields.', icon: Rows3 },
    json: { label: 'JSON', description: 'Structured data for developers.', icon: Braces },
};

/** A field handle derived from its label: "Job title" becomes `job_title`. */
export function handleFrom(label: string) {
    const handle = label
        .normalize('NFKD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .replace(/^[0-9_]+/, '')
        .slice(0, 64);

    return handle;
}

export function newField(type: FieldType, collections: { handle: string }[]): SchemaField {
    const base = { handle: '', label: '', _key: `f${(nextKey += 1)}`, _auto: true };

    switch (type) {
        case 'select':
            return { ...base, type, options: [{ value: 'option_1', label: 'Option 1' }] };
        case 'relation':
            return { ...base, type, collection: collections[0]?.handle ?? '' };
        case 'repeater':
        case 'group':
            return { ...base, type, fields: [] };
        default:
            return { ...base, type } as SchemaField;
    }
}

let nextKey = 0;

/** Gives every field a stable key for the builder, recursively. */
export function withKeys(fields: SchemaField[]): SchemaField[] {
    return fields.map((field) => ({
        ...field,
        _key: field._key ?? `f${(nextKey += 1)}`,
        ...('fields' in field && { fields: withKeys(field.fields) }),
    }));
}

/** The schema as the server stores it, without the builder's own keys. */
export function withoutKeys(fields: SchemaField[]): SchemaField[] {
    return fields.map(({ _key: _ignoredKey, _auto: _ignoredAuto, ...field }) => ({
        ...field,
        ...('fields' in field && { fields: withoutKeys(field.fields) }),
    })) as SchemaField[];
}
