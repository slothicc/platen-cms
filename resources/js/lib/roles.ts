import type { Role } from '@/types';

export const roles: Record<Role, { label: string; description: string }> = {
    admin: {
        label: 'Administrator',
        description: 'Full access, including users, settings and publishing.',
    },
    editor: {
        label: 'Editor',
        description: 'Creates, designs and publishes any content.',
    },
    author: {
        label: 'Author',
        description: 'Writes and edits content without changing the design.',
    },
    viewer: {
        label: 'Viewer',
        description: 'Read-only access to the admin and previews.',
    },
};

export const roleOrder: Role[] = ['admin', 'editor', 'author', 'viewer'];
