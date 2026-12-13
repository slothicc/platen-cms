/** Page-level settings stored in a page's content: its template and search/social metadata. */
import { z } from 'zod';

export const templates = {
    default: { label: 'Standard', description: 'With the site header and footer.' },
    landing: { label: 'Landing', description: 'No header or footer, for campaigns and one-off pages.' },
} as const;

export type TemplateName = keyof typeof templates;

export const pageMeta = z.strictObject({
    title: z
        .string()
        .max(120)
        .optional()
        .describe('Shown in search results and browser tabs. Leave empty to use the page title.')
        .meta({ title: 'Search title' }),
    description: z
        .string()
        .max(320)
        .optional()
        .describe('A short summary for search results and link previews. Around 150 characters works best.')
        .meta({ title: 'Search description', widget: 'textarea' }),
    image: z
        .int()
        .positive()
        .optional()
        .describe('The image shown when the page is shared, from the media library.')
        .meta({ title: 'Sharing image', widget: 'media' }),
    noindex: z
        .boolean()
        .optional()
        .describe('Ask search engines not to list this page.')
        .meta({ title: 'Hide from search engines' }),
});

export type PageMeta = z.output<typeof pageMeta>;
