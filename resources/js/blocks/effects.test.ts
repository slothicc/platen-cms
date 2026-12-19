import { describe, expect, it } from 'vitest';

import { effectProperties, effectsCss, effectsScript } from './effects.ts';
import { defaultTokens, type Tokens } from './tokens.ts';

const withEffects = (effects: Tokens['effects']): Tokens => ({ ...defaultTokens, effects });

describe('effectProperties', () => {
    const shadow = (name: string) => (name === 'float' ? 'var(--shadow-float)' : undefined);

    it('uses individual transform properties so effects compose', () => {
        expect(
            effectProperties({ opacity: 0, translateX: '-10%', translateY: '2rem', scale: 0.9, rotate: -12 }, shadow),
        ).toEqual({ opacity: '0', translate: '-10% 2rem', scale: '0.9', rotate: '-12deg' });
        expect(effectProperties({ translateY: '1rem' }, shadow)).toEqual({ translate: '0 1rem' });
    });

    it('leaves out values that are mid-edit or unsafe', () => {
        expect(
            effectProperties(
                {
                    opacity: 4,
                    translateY: 'url(x)',
                    scale: Number.NaN,
                    blur: '1rem; color: red',
                    shadow: 'missing',
                    color: 'red',
                } as never,
                shadow,
            ),
        ).toEqual({});
    });

    it('turns a shadow name and a blur into properties', () => {
        expect(effectProperties({ blur: '4px', shadow: 'float' }, shadow)).toEqual({
            filter: 'blur(4px)',
            boxShadow: 'var(--shadow-float)',
        });
    });
});

describe('effectsCss', () => {
    const css = effectsCss(defaultTokens);

    it('keeps every rule inside the no-preference motion query', () => {
        expect(css.startsWith('@media (prefers-reduced-motion:no-preference){')).toBe(true);
        expect(css.endsWith('}')).toBe(true);
    });

    it('hides an in-view block only where scripts run, and reveals it with the theme timing', () => {
        expect(css).toContain('@media (scripting:enabled){');
        expect(css).toContain('.pb-root [data-effect~="reveal-up"]:not([data-in-view]){opacity:0;translate:0 2rem;}');
        expect(css).toContain(
            '.pb-root [data-effect~="reveal-up"]{transition:opacity var(--duration-slow) var(--easing-out),translate var(--duration-slow) var(--easing-out);}',
        );
    });

    it('moves a hovered block to its end state', () => {
        expect(css).toContain(
            '.pb-root [data-effect~="hover-lift"]:hover{translate:0 -4px;box-shadow:var(--shadow-float);}',
        );
        expect(css).toContain(
            'transition:translate var(--duration-fast) var(--easing-out),box-shadow var(--duration-fast)',
        );
    });

    it('uses scroll timelines only where the browser has them', () => {
        expect(css).toContain('@supports (animation-timeline:view()){@keyframes pb-effect-parallax-slow{');
        expect(css).toContain('from{translate:0 -10%;}to{translate:0 10%;}');
        expect(css).toContain('animation:pb-effect-parallax-slow linear both;animation-timeline:view();');
    });

    it('falls back to a default timing when a duration or easing is gone', () => {
        const tokens = withEffects({
            gone: { trigger: 'hover', to: { scale: 1.1 }, duration: 'missing', easing: 'missing' },
        });

        expect(effectsCss(tokens)).toContain('transition:scale 400ms ease;');
    });

    it('skips unsafe names and presets with nothing to do', () => {
        const tokens = withEffects({
            'Bad Name"]{}': { trigger: 'hover', to: { scale: 2 } },
            empty: { trigger: 'in-view', from: {} },
            odd: { trigger: 'in-view' },
        });

        expect(effectsCss(tokens)).toBe('');
    });

    it('is empty when the theme has no effects', () => {
        expect(effectsCss(withEffects({}))).toBe('');
        expect(effectsCss({ ...defaultTokens, effects: undefined } as unknown as Tokens)).toBe('');
    });
});

describe('effectsScript', () => {
    it('reveals what it observes, and shows everything where there is no observer', () => {
        expect(effectsScript).toContain('setAttribute("data-in-view","")');
        expect(effectsScript).toContain('o?o.observe(e):e.setAttribute("data-in-view","")');
    });
});
