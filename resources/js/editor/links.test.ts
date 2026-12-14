import { expect, test } from 'vite-plus/test';

import { anchorsIn, customLink, describeLink, type LinkTargets, linkSuggestions } from './links.ts';

const targets: LinkTargets = {
    pages: [
        { id: '1', title: 'About us', slug: 'about' },
        { id: '2', title: 'Pricing', slug: 'pricing' },
        { id: '3', title: 'Team', slug: 'about/team' },
    ],
    anchors: [{ blockId: 'h', anchor: 'faq', label: 'Frequently asked questions' }],
    currentPageId: '2',
};

test('anchors are collected from the whole tree, labelled by their content', () => {
    expect(
        anchorsIn([
            {
                id: 's',
                type: 'section',
                anchor: 'intro',
                children: [{ id: 'h', type: 'heading', anchor: 'welcome', props: { text: 'Welcome' } }],
            },
        ]),
    ).toEqual([
        { blockId: 's', anchor: 'intro', label: 'Section' },
        { blockId: 'h', anchor: 'welcome', label: 'Welcome' },
    ]);
});

test('typed text becomes a usable link where it can', () => {
    expect(customLink('https://example.com')?.href).toBe('https://example.com');
    expect(customLink('example.com/docs')?.href).toBe('https://example.com/docs');
    expect(customLink('hello@example.com')).toMatchObject({ kind: 'email', href: 'mailto:hello@example.com' });
    expect(customLink('+61 (2) 9999 0000')).toMatchObject({ kind: 'phone', href: 'tel:+61299990000' });
    expect(customLink('#faq')).toMatchObject({ kind: 'anchor', href: '#faq' });
    expect(customLink('about us')).toBeNull();
    expect(customLink('javascript:alert(1)')).toBeNull();
});

test('pages and anchors are found by title or address', () => {
    const about = linkSuggestions('about', targets);
    expect(about.pages.map((page) => page.href)).toEqual(['/about', '/about/team']);
    expect(about.custom).toBeNull();

    expect(linkSuggestions('/pricing', targets).pages).toEqual([
        { kind: 'page', href: '/pricing', title: 'Pricing', detail: 'This page' },
    ]);
    expect(linkSuggestions('#faq', targets).anchors.map((anchor) => anchor.href)).toEqual(['#faq']);
    expect(linkSuggestions('asked', targets).anchors).toHaveLength(1);
});

test('a typed link is offered unless it is already listed', () => {
    expect(linkSuggestions('/pricing', targets).custom).toBeNull();
    expect(linkSuggestions('/pricing#plans', targets).custom?.href).toBe('/pricing#plans');
});

test('links read as the page or section they point to', () => {
    expect(describeLink('/about', targets)).toMatchObject({ kind: 'page', title: 'About us' });
    expect(describeLink('/about#team', targets)).toMatchObject({
        kind: 'page',
        title: 'About us',
        detail: '/about#team',
    });
    expect(describeLink('#faq', targets)).toMatchObject({ kind: 'anchor', title: 'Frequently asked questions' });
    expect(describeLink('https://example.com', targets)).toMatchObject({ kind: 'web', title: 'https://example.com' });
});
