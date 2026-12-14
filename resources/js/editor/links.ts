import type { BlockNode } from '../blocks/document.ts';
import { blockName, blockSummary } from './block-meta.ts';

/** Links the published site accepts, matching `linkHref` in the block definitions. */
export const safeHref = /^(https?:\/\/|mailto:|tel:|\/|#)/;

export type LinkablePage = { id: string; title: string; slug: string | null };
export type Anchor = { blockId: string; anchor: string; label: string };
export type LinkTargets = { pages: LinkablePage[]; anchors: Anchor[]; currentPageId?: string };

export type LinkOption = {
    kind: 'page' | 'anchor' | 'web' | 'email' | 'phone';
    href: string;
    title: string;
    detail?: string;
};

export function pageHref(page: LinkablePage) {
    return page.slug ? `/${page.slug}` : '/';
}

/** Every block on the page with an anchor, in document order. */
export function anchorsIn(blocks: BlockNode[]): Anchor[] {
    return blocks.flatMap((block) => [
        ...(block.anchor
            ? [{ blockId: block.id, anchor: block.anchor, label: blockSummary(block) ?? blockName(block.type) }]
            : []),
        ...anchorsIn(block.children ?? []),
    ]);
}

function customKind(href: string): LinkOption['kind'] {
    if (href.startsWith('mailto:')) return 'email';
    if (href.startsWith('tel:')) return 'phone';
    if (href.startsWith('#')) return 'anchor';
    if (href.startsWith('/')) return 'page';

    return 'web';
}

/** What someone typed, as a link the site accepts: a bare domain gets https://, an email address mailto:. */
export function customLink(query: string): LinkOption | null {
    const text = query.trim();

    let href: string | null = null;
    if (safeHref.test(text)) {
        href = text;
    } else if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) {
        href = `mailto:${text}`;
    } else if (/^\+?[\d\s()-]{6,}$/.test(text)) {
        href = `tel:${text.replace(/[\s()-]/g, '')}`;
    } else if (/^[\w-]+(\.[\w-]+)+(:\d+)?([/?#]\S*)?$/.test(text)) {
        href = `https://${text}`;
    }

    return href ? { kind: customKind(href), href, title: href } : null;
}

const matches = (query: string, ...texts: string[]) => texts.some((text) => text.toLowerCase().includes(query));

/** The pages and anchors that match a search, with what was typed first when it's a usable link itself. */
export function linkSuggestions(query: string, targets: LinkTargets) {
    const text = query.trim().toLowerCase();
    const term = text.replace(/^[/#]/, '');

    const pages = targets.pages
        .filter((page) => matches(term, page.title, pageHref(page)))
        .map<LinkOption>((page) => ({
            kind: 'page',
            href: pageHref(page),
            title: page.title,
            detail: page.id === targets.currentPageId ? 'This page' : pageHref(page),
        }));
    const anchors = targets.anchors
        .filter((anchor) => matches(term, anchor.anchor, anchor.label))
        .map<LinkOption>((anchor) => ({
            kind: 'anchor',
            href: `#${anchor.anchor}`,
            title: anchor.label,
            detail: `#${anchor.anchor}`,
        }));

    const custom = customLink(query);
    const known = [...pages, ...anchors].some((option) => option.href === custom?.href);

    return { custom: custom && !known ? custom : null, pages, anchors };
}

/** How a link reads in the editor: the page or section it points to, or the address itself. */
export function describeLink(href: string, targets: LinkTargets): LinkOption {
    const [path = '', hash] = href.split('#');
    const page = path ? targets.pages.find((candidate) => pageHref(candidate) === path) : undefined;
    const anchor = !path && hash ? targets.anchors.find((candidate) => candidate.anchor === hash) : undefined;

    if (page) {
        return { kind: 'page', href, title: page.title, detail: href };
    }
    if (anchor) {
        return { kind: 'anchor', href, title: anchor.label, detail: href };
    }

    return { kind: customKind(href), href, title: href };
}
