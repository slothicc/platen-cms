import { expect, test } from 'vite-plus/test';

import { deviceValues, effectiveValue, setDeviceValue, setStateValue } from './responsive.ts';

test('a desktop value applies on every device', () => {
    const style = setDeviceValue(undefined, 'fontSize', 'desktop', '3rem');

    expect(style).toEqual({ base: { fontSize: '3rem' } });
    expect(deviceValues(style, 'fontSize')).toEqual({ desktop: '3rem', tablet: undefined, mobile: undefined });
});

test('tablet and mobile override the size above them, mobile first', () => {
    let style = setDeviceValue(undefined, 'fontSize', 'desktop', '3rem');
    style = setDeviceValue(style, 'fontSize', 'mobile', '2rem');

    expect(style).toEqual({ base: { fontSize: '2rem' }, md: { fontSize: '3rem' } });
    expect(effectiveValue(style, 'fontSize', 'tablet')).toBe('3rem');

    style = setDeviceValue(style, 'fontSize', 'tablet', '2.5rem');
    expect(style).toEqual({ base: { fontSize: '2rem' }, md: { fontSize: '2.5rem' }, lg: { fontSize: '3rem' } });
    expect(deviceValues(style, 'fontSize')).toEqual({ desktop: '3rem', tablet: '2.5rem', mobile: '2rem' });
});

test('clearing an override goes back to inheriting', () => {
    let style = setDeviceValue(
        { base: { fontSize: '2rem' }, md: { fontSize: '3rem' } },
        'fontSize',
        'mobile',
        undefined,
    );

    expect(style).toEqual({ base: { fontSize: '3rem' } });

    style = setDeviceValue(style, 'fontSize', 'desktop', undefined);
    expect(style).toBeUndefined();
});

test('a value only on smaller screens is unset above them', () => {
    const style = setDeviceValue(undefined, 'textAlign', 'mobile', 'center');

    expect(style).toEqual({ base: { textAlign: 'center' }, md: { textAlign: 'unset' } });
});

test('other properties, states and xl are left alone', () => {
    const style = setDeviceValue(
        { base: { color: 'red' }, sm: { fontSize: '1rem' }, xl: { fontSize: '4rem' }, hover: { color: 'blue' } },
        'fontSize',
        'desktop',
        '2rem',
    );

    expect(style).toEqual({
        base: { color: 'red', fontSize: '2rem' },
        xl: { fontSize: '4rem' },
        hover: { color: 'blue' },
    });
    expect(setStateValue(style, 'color', 'hover', undefined)).toEqual({
        base: { color: 'red', fontSize: '2rem' },
        xl: { fontSize: '4rem' },
    });
});

test("a value only on smaller screens gives way to the block's own value above them", () => {
    const defaults = { base: { fontSize: 'token:type.h1' } };
    const style = setDeviceValue(undefined, 'fontSize', 'mobile', '2rem', defaults);

    expect(style).toEqual({ base: { fontSize: '2rem' }, md: { fontSize: 'token:type.h1' } });
    expect(deviceValues(style, 'fontSize', defaults)).toEqual({
        desktop: undefined,
        tablet: undefined,
        mobile: '2rem',
    });
    expect(setDeviceValue(style, 'fontSize', 'mobile', undefined, defaults)).toBeUndefined();
});
