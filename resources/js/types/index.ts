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
        };
    };
};
