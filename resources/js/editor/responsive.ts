import type { StyleKey, StyleObject, StyleProperty } from '../blocks/define.ts';

/**
 * Editors think desktop first, like most page builders: a desktop value applies everywhere, and tablet and
 * mobile may override it. Style objects are mobile first (`base`, then `md` and `lg` from 768px and 1024px),
 * so these helpers translate between the two.
 */
export const devices = ['desktop', 'tablet', 'mobile'] as const;
export type Device = (typeof devices)[number];

export type StyleValue = string | number;

type Breakpoint = 'base' | 'sm' | 'md' | 'lg';

const cascade: Record<Device, Breakpoint[]> = {
    mobile: ['base'],
    tablet: ['md', 'sm', 'base'],
    desktop: ['lg', 'md', 'sm', 'base'],
};

/** The value a property has on a device, after the cascade. */
export function effectiveValue(style: StyleObject | undefined, property: StyleProperty, device: Device) {
    for (const key of cascade[device]) {
        const value = style?.[key]?.[property];
        if (value !== undefined) {
            return value;
        }
    }

    return undefined;
}

const same = (a: StyleValue | undefined, b: StyleValue | undefined) => String(a) === String(b);

/**
 * Each device's own value: `undefined` on tablet or mobile means it inherits from the larger size, and on
 * desktop that the block's own styling (`defaults`) applies.
 */
export function deviceValues(style: StyleObject | undefined, property: StyleProperty, defaults?: StyleObject) {
    const desktop = effectiveValue(style, property, 'desktop');
    const tablet = effectiveValue(style, property, 'tablet');
    const mobile = effectiveValue(style, property, 'mobile');

    return {
        desktop: defaults && same(desktop, effectiveValue(defaults, property, 'desktop')) ? undefined : desktop,
        tablet: same(tablet, desktop) ? undefined : tablet,
        mobile: same(mobile, tablet) ? undefined : mobile,
    };
}

function withRule(style: StyleObject, key: StyleKey, property: StyleProperty, value: StyleValue | undefined) {
    const rules = { ...style[key] };
    if (value === undefined) {
        delete rules[property];
    } else {
        rules[property] = value;
    }

    const next = { ...style, [key]: rules };
    if (Object.keys(rules).length === 0) {
        delete next[key];
    }

    return next;
}

/**
 * Sets a property on one device, or clears it with `undefined` (on tablet and mobile, clearing goes back to
 * inheriting). Rewrites the property's `base`/`md`/`lg` values; `xl` and the states are left alone.
 * `defaults` is the block's own styling, which larger sizes fall back to when only a smaller one is set.
 */
export function setDeviceValue(
    style: StyleObject | undefined,
    property: StyleProperty,
    device: Device,
    value: StyleValue | undefined,
    defaults?: StyleObject,
): StyleObject | undefined {
    const values = { ...deviceValues(style, property, defaults), [device]: value };

    const desktop = values.desktop;
    const tablet = values.tablet ?? desktop;
    const mobile = values.mobile ?? tablet;
    // A smaller size can set a value the larger ones don't have. Stop it carrying upwards by restoring the
    // block's own value there, or `unset` when it has none.
    const upwards = (value: StyleValue | undefined, below: StyleValue | undefined, size: Device) =>
        same(value, below) ? undefined : (value ?? effectiveValue(defaults, property, size) ?? 'unset');

    let next: StyleObject = { ...style };
    next = withRule(next, 'sm', property, undefined);
    next = withRule(next, 'base', property, mobile);
    next = withRule(next, 'md', property, upwards(tablet, mobile, 'tablet'));
    next = withRule(next, 'lg', property, upwards(desktop, tablet, 'desktop'));

    return Object.keys(next).length > 0 ? next : undefined;
}

/** Reads and writes the style for a state (`hover`, `focus-visible`), which isn't split by device. */
export function stateValue(style: StyleObject | undefined, property: StyleProperty, state: StyleKey) {
    return style?.[state]?.[property];
}

export function setStateValue(
    style: StyleObject | undefined,
    property: StyleProperty,
    state: StyleKey,
    value: StyleValue | undefined,
): StyleObject | undefined {
    const next = withRule({ ...style }, state, property, value);

    return Object.keys(next).length > 0 ? next : undefined;
}
