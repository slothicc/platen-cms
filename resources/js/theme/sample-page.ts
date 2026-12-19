const paragraph = (text: string) => ({
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
});

const card = (id: string, title: string, text: string) => ({
    id,
    type: 'stack',
    variant: 'card',
    props: { gap: 'sm' },
    children: [
        { id: `${id}-title`, type: 'heading', props: { level: 3, text: title } },
        { id: `${id}-text`, type: 'text', variant: 'small', props: { content: paragraph(text) } },
    ],
});

/** What the theme editor previews tokens on: a hero, a band of cards in the dark scheme, and a call to action. */
export function samplePage(darkScheme: string | undefined) {
    return [
        {
            id: 'hero',
            type: 'section',
            props: {},
            children: [
                {
                    id: 'hero-width',
                    type: 'container',
                    props: { width: 'default' },
                    children: [
                        {
                            id: 'hero-stack',
                            type: 'stack',
                            props: { gap: 'md' },
                            children: [
                                {
                                    id: 'hero-eyebrow',
                                    type: 'heading',
                                    variant: 'eyebrow',
                                    props: { level: 2, text: 'Design tokens' },
                                },
                                {
                                    id: 'hero-title',
                                    type: 'heading',
                                    props: { level: 1, text: 'Design that holds together' },
                                },
                                {
                                    id: 'hero-text',
                                    type: 'text',
                                    props: {
                                        content: paragraph(
                                            'Every colour, size and space on this page comes from the theme, so a change here reaches the whole site.',
                                        ),
                                    },
                                },
                                {
                                    id: 'hero-actions',
                                    type: 'stack',
                                    props: { direction: 'horizontal', gap: 'sm', wrap: true },
                                    children: [
                                        {
                                            id: 'hero-primary',
                                            type: 'button',
                                            variant: 'primary',
                                            props: { label: 'Get started', href: '#' },
                                        },
                                        {
                                            id: 'hero-secondary',
                                            type: 'button',
                                            variant: 'secondary',
                                            props: { label: 'Read more', href: '#' },
                                        },
                                    ],
                                },
                            ],
                        },
                    ],
                },
            ],
        },
        {
            id: 'cards',
            type: 'section',
            props: darkScheme ? { scheme: darkScheme } : {},
            children: [
                {
                    id: 'cards-width',
                    type: 'container',
                    props: { width: 'default' },
                    children: [
                        {
                            id: 'cards-grid',
                            type: 'grid',
                            props: { columns: 3, gap: 'md' },
                            children: [
                                card('card-1', 'Fluid type', 'Headings grow smoothly with the screen.'),
                                card('card-2', 'Colour schemes', 'A section can switch scheme on its own.'),
                                card('card-3', 'Spacing scale', 'Gaps and padding follow one rhythm.'),
                            ],
                        },
                    ],
                },
            ],
        },
    ];
}
