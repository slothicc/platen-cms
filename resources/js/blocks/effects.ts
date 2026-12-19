import type { Tokens } from './tokens.ts';

/** Effect presets: what a block does as it scrolls into view, as the page scrolls past, or on hover. */

export type EffectState = {
    opacity?: number;
    translateX?: string;
    translateY?: string;
    scale?: number;
    /** Degrees. */
    rotate?: number;
    blur?: string;
    /** The name of one of the theme's shadows. Only a hover effect changes it. */
    shadow?: string;
};

export type EffectTrigger = 'in-view' | 'scroll' | 'hover';

/**
 * `in-view` starts at `from` and settles where the block already is, `hover` moves to `to`, and `scroll`
 * moves from `from` to `to` (or to where the block is) as the block crosses the screen.
 */
export type EffectPreset = {
    trigger: EffectTrigger;
    from?: EffectState;
    to?: EffectState;
    /** The name of one of the theme's durations. Scroll effects follow the scroll position instead. */
    duration?: string;
    /** The name of one of the theme's easings. */
    easing?: string;
};

export const effectTriggers: Record<EffectTrigger, { label: string; description: string }> = {
    'in-view': { label: 'Scrolls into view', description: 'Plays once, when the block first appears on screen.' },
    scroll: { label: 'Follows the scroll', description: 'Moves as the block travels up the screen.' },
    hover: { label: 'On hover', description: 'Changes while the pointer is over the block.' },
};

const namePattern = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const offsetPattern = /^-?[0-9]+(\.[0-9]+)?(rem|em|px|%)$/;
const lengthPattern = /^[0-9]+(\.[0-9]+)?(rem|em|px)$/;

const within = (value: unknown, min: number, max: number): value is number =>
    typeof value === 'number' && value >= min && value <= max;

/**
 * The CSS properties an effect state changes, as `translate`, `scale` and `rotate` rather than `transform`,
 * so effects on one block compose instead of replacing each other. Unsaved presets may be mid-edit, so
 * anything that isn't a valid value is left out. `shadow` says what a shadow's name stands for.
 */
export function effectProperties(state: EffectState | undefined, shadow: (name: string) => string | undefined) {
    const properties: Record<string, string> = {};
    if (!state || typeof state !== 'object') {
        return properties;
    }

    if (within(state.opacity, 0, 1)) {
        properties.opacity = String(state.opacity);
    }

    const x = typeof state.translateX === 'string' && offsetPattern.test(state.translateX) ? state.translateX : null;
    const y = typeof state.translateY === 'string' && offsetPattern.test(state.translateY) ? state.translateY : null;
    if (x || y) {
        properties.translate = `${x ?? 0} ${y ?? 0}`;
    }

    if (within(state.scale, 0.1, 3)) {
        properties.scale = String(state.scale);
    }

    if (within(state.rotate, -360, 360)) {
        properties.rotate = `${state.rotate}deg`;
    }

    if (typeof state.blur === 'string' && lengthPattern.test(state.blur)) {
        properties.filter = `blur(${state.blur})`;
    }

    const boxShadow = typeof state.shadow === 'string' ? shadow(state.shadow) : undefined;
    if (boxShadow) {
        properties.boxShadow = boxShadow;
    }

    return properties;
}

const kebab = (property: string) => property.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

const declarations = (properties: Record<string, string>) =>
    Object.entries(properties)
        .map(([property, value]) => `${kebab(property)}:${value};`)
        .join('');

/** The `transition` for the properties an effect changes, in the theme's own duration and easing. */
function transition(preset: EffectPreset, properties: string[], tokens: Tokens) {
    const duration =
        preset.duration && tokens.duration[preset.duration] ? `var(--duration-${preset.duration})` : '400ms';
    const easing = preset.easing && tokens.easing[preset.easing] ? `var(--easing-${preset.easing})` : 'ease';

    return `transition:${properties.map((property) => `${kebab(property)} ${duration} ${easing}`).join(',')};`;
}

/**
 * The CSS for the theme's effect presets, which blocks opt into with `data-effect="name"`. Every rule is
 * inside `prefers-reduced-motion: no-preference`, so people who ask for less motion get none. A block
 * starts hidden only where scripts run, since the runtime is what reveals it; scroll effects use the
 * browser's own scroll timelines, and are left out where those aren't supported.
 */
export function effectsCss(tokens: Tokens) {
    const shadow = (name: string) =>
        namePattern.test(name) && tokens.shadow[name] !== undefined ? `var(--shadow-${name})` : undefined;
    const inView: string[] = [];
    const hover: string[] = [];
    const scroll: string[] = [];

    for (const [name, preset] of Object.entries(tokens.effects ?? {})) {
        if (!namePattern.test(name) || typeof preset !== 'object' || preset === null) {
            continue;
        }

        const selector = `.pb-root [data-effect~="${name}"]`;
        const from = effectProperties(preset.from, shadow);
        const to = effectProperties(preset.to, shadow);

        if (preset.trigger === 'in-view' && Object.keys(from).length > 0) {
            inView.push(
                `${selector}:not([data-in-view]){${declarations(from)}}`,
                `${selector}{${transition(preset, Object.keys(from), tokens)}}`,
            );
        } else if (preset.trigger === 'hover' && Object.keys(to).length > 0) {
            hover.push(
                `${selector}{${transition(preset, Object.keys(to), tokens)}}`,
                `${selector}:hover{${declarations(to)}}`,
            );
        } else if (preset.trigger === 'scroll' && Object.keys(from).length + Object.keys(to).length > 0) {
            const keyframes = `pb-effect-${name}`;
            scroll.push(
                `@keyframes ${keyframes}{${Object.keys(from).length > 0 ? `from{${declarations(from)}}` : ''}` +
                    `${Object.keys(to).length > 0 ? `to{${declarations(to)}}` : ''}}`,
                `${selector}{animation:${keyframes} linear both;animation-timeline:view();}`,
            );
        }
    }

    const rules = [
        inView.length > 0 ? `@media (scripting:enabled){${inView.join('')}}` : '',
        hover.join(''),
        scroll.length > 0 ? `@supports (animation-timeline:view()){${scroll.join('')}}` : '',
    ].join('');

    return rules ? `@media (prefers-reduced-motion:no-preference){${rules}}` : '';
}

/**
 * Reveals blocks with an in-view effect the first time they reach the screen, by setting `data-in-view`.
 * Without `IntersectionObserver` everything is shown straight away. It also watches for blocks added later.
 * Published pages carry it inline only when the theme has an in-view effect.
 */
export const effectsScript =
    '(function(){var s=new WeakSet,o="IntersectionObserver"in window?new IntersectionObserver(function(e){' +
    'e.forEach(function(i){if(i.isIntersecting){i.target.setAttribute("data-in-view","");o.unobserve(i.target)}})},' +
    '{rootMargin:"0px 0px -8% 0px"}):null;function r(){document.querySelectorAll("[data-effect]:not([data-in-view])")' +
    '.forEach(function(e){if(!s.has(e)){s.add(e);o?o.observe(e):e.setAttribute("data-in-view","")}})}r();' +
    'new MutationObserver(r).observe(document.documentElement,{childList:true,subtree:true})})();';
