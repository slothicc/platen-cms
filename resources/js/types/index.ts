export type Role = 'admin' | 'editor' | 'author' | 'viewer';

export type User = {
    id: number;
    name: string;
    email: string;
    role: Role;
    email_verified_at: string | null;
    created_at: string;
    updated_at: string;
};

export type AuthUser = Pick<User, 'id' | 'name' | 'email' | 'role'>;

export type Toast = {
    kind: 'success' | 'error' | 'info';
    message: string;
};

export type SharedProps = {
    name: string;
    status: string | null;
    auth: {
        user: AuthUser | null;
        can: {
            manageUsers: boolean;
            design: boolean;
            viewPages: boolean;
            createPages: boolean;
            manageCollections: boolean;
            viewMedia: boolean;
            uploadMedia: boolean;
        };
    };
    /** Every collection, for the navigation. */
    navCollections: NavCollection[];
};

export type NavCollection = { handle: string; name: string; icon: string | null };

export type AuthorType = 'user' | 'agent';

export type PageDocument = {
    id: string;
    kind: 'page';
    slug: string;
    title: string;
    draft_revision_id: number | null;
    published_revision_id: number | null;
    created_by: number | null;
    created_at: string;
    updated_at: string;
};

export type HistoryEntry = {
    id: number;
    number: number;
    message: string | null;
    authorType: AuthorType;
    authorName: string | null;
    createdAt: string;
};

export type Revision = {
    id: number;
    document_id: string;
    number: number;
    content: unknown;
    schema_version: number;
    author_type: AuthorType;
    author_id: number;
    message: string | null;
    created_at: string;
};

/** One RFC 6902 JSON Patch operation. */
export type PatchOperation = {
    op: 'add' | 'remove' | 'replace' | 'move' | 'copy' | 'test';
    path: string;
    from?: string;
    value?: unknown;
};

export type CollectionSummary = {
    handle: string;
    name: string;
    singularName: string;
    icon: string | null;
    /** Where each record is published, such as `/team/{slug}`. */
    routePattern: string | null;
};

export type RecordDocument = Omit<PageDocument, 'kind' | 'slug'> & {
    kind: 'record';
    collection_id: number;
    slug: string;
};
