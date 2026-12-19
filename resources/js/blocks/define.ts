/**
 * The block definition format, plus the style rules shared with the Rust validator through
 * `blocks.manifest.json`. This file and every `schema.ts` run under plain Node when the manifest is
 * built, so they import with relative `.ts` paths and `import type` only.
 */
import type { ReactNode } from 'react';
import { z } from 'zod';

export const breakpoints = ['sm', 'md', 'lg', 'xl'] as const;
export const states = ['hover', 'focus-visible'] as const;
export const styleKeys = ['base', ...breakpoints, ...states, 'reduced-motion'] as const;

export const styleProperties = [
    // Layout and positioning
    'display',
    'position',
    'inset',
    'top',
    'right',
    'bottom',
    'left',
    'zIndex',
    'overflow',
    'overflowX',
    'overflowY',
    'isolation',
    'visibility',
    'boxSizing',
    // Flex and grid
    'flexDirection',
    'flexWrap',
    'flex',
    'flexGrow',
    'flexShrink',
    'flexBasis',
    'order',
    'justifyContent',
    'justifyItems',
    'justifySelf',
    'alignContent',
    'alignItems',
    'alignSelf',
    'placeContent',
    'placeItems',
    'placeSelf',
    'gap',
    'rowGap',
    'columnGap',
    'gridTemplateColumns',
    'gridTemplateRows',
    'gridTemplateAreas',
    'gridAutoFlow',
    'gridAutoColumns',
    'gridAutoRows',
    'gridColumn',
    'gridRow',
    'gridArea',
    // Spacing
    'margin',
    'marginTop',
    'marginRight',
    'marginBottom',
    'marginLeft',
    'marginBlock',
    'marginInline',
    'padding',
    'paddingTop',
    'paddingRight',
    'paddingBottom',
    'paddingLeft',
    'paddingBlock',
    'paddingInline',
    // Sizing
    'width',
    'minWidth',
    'maxWidth',
    'height',
    'minHeight',
    'maxHeight',
    'aspectRatio',
    'objectFit',
    'objectPosition',
    // Typography
    'fontFamily',
    'fontSize',
    'fontWeight',
    'fontStyle',
    'lineHeight',
    'letterSpacing',
    'textAlign',
    'textTransform',
    'textDecoration',
    'textWrap',
    'whiteSpace',
    // Colour and backgrounds
    'color',
    'background',
    'backgroundColor',
    'backgroundImage',
    'backgroundSize',
    'backgroundPosition',
    'backgroundRepeat',
    // Borders, radius and shadows
    'border',
    'borderTop',
    'borderRight',
    'borderBottom',
    'borderLeft',
    'borderWidth',
    'borderStyle',
    'borderColor',
    'borderRadius',
    'outline',
    'outlineOffset',
    'boxShadow',
    'textShadow',
    // Effects
    'opacity',
    'transform',
    'transformOrigin',
    'translate',
    'rotate',
    'scale',
    'filter',
    'backdropFilter',
    'mixBlendMode',
    'clipPath',
    'transition',
    'transitionProperty',
    'transitionDuration',
    'transitionTimingFunction',
    'transitionDelay',
] as const;

/** Properties that accept a bare number. Every other number needs a unit, so it must be written as text. */
export const unitlessProperties = ['zIndex', 'flexGrow', 'flexShrink', 'order', 'fontWeight', 'lineHeight', 'opacity'];

/** `token:spacing.md` compiles to `var(--spacing-md)`. The theme decides which names exist in each group. */
export const tokenGroups = [
    'color',
    'spacing',
    'type',
    'font',
    'radius',
    'shadow',
    'gradient',
    'container',
    'duration',
    'easing',
] as const;

export type StyleKey = (typeof styleKeys)[number];
export type StyleProperty = (typeof styleProperties)[number];
export type StyleRules = Partial<Record<StyleProperty, string | number>>;
export type StyleObject = Partial<Record<StyleKey, StyleRules>>;

export const tokenName = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);

export const spacing = z.enum(['none', 'xs', 'sm', 'md', 'lg', 'xl', 'section']);

export function spacingValue(size: z.output<typeof spacing>) {
    return size === 'none' ? '0' : `token:spacing.${size}`;
}

/** A block's anchor, rendered as its HTML `id` so links can jump to it with `#name`. */
export const anchorPattern = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;

export const linkHref = z
    .string()
    .max(2000)
    .regex(/^(https?:\/\/|mailto:|tel:|\/|#)/, 'Links must start with https://, http://, mailto:, tel:, / or #.');

export type BlockDefinition<Props extends z.ZodType = z.ZodType> = {
    /** The `type` stored in content, such as `heading`. */
    type: string;
    name: string;
    /** Written for LLMs as much as people: what the block is for and how to compose it. */
    description: string;
    category: 'layout' | 'element';
    /** Bump with a content migration whenever the props schema changes incompatibly. */
    version: number;
    props: Props;
    /** Named style presets. The first is the default. */
    variants?: Record<string, { label: string; description?: string; style: StyleObject }>;
    accepts?: {
        /** `true` for any block, or the block types allowed as children. */
        children?: boolean | string[];
        bindings?: boolean;
        effects?: boolean;
        /** A partial theme that applies to what is inside the block, such as a section on another palette. */
        theme?: boolean;
    };
    /** Needs client-side JavaScript on the published site. */
    interactive?: boolean;
    /** A prop the editor lets people type into on the canvas; `rich` for rich text. */
    inline?: { prop: string; rich?: boolean };
    /** What the editor inserts when someone adds this block. */
    starter?: Starter;
    /** The Style tab sections that suit this block. Defaults to all of them. */
    styles?: StyleGroup[];
    /** The block's own styling, derived from its props. Variants and the author's style object override it. */
    style?: (props: z.output<Props>) => StyleObject;
};

export type Starter = { props?: Record<string, unknown>; children?: (Starter & { type: string })[] };

/**
 * Hints for the editor's generated props form, stored with `.meta({ widget })`. Unhinted fields get a
 * control from their type.
 */
export type Widget = 'richtext' | 'media' | 'icon' | 'shape' | 'link' | 'scheme' | 'gradient' | 'textarea';

/** Sections of the editor's Style tab. Every property stays editable under Advanced. */
export const styleGroups = ['typography', 'colour', 'spacing', 'size', 'border', 'effects'] as const;

export type StyleGroup = (typeof styleGroups)[number];

export function defineBlock<Props extends z.ZodType>(definition: BlockDefinition<Props>) {
    return definition;
}

export type BlockComponentProps<Props> = {
    props: Props;
    /** Spread onto the block's root element: it carries the hooks its compiled styles target. */
    attributes: { 'data-block': string; className: string; id?: string; 'data-effect'?: string };
    children?: ReactNode;
};
