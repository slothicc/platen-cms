import {
    AlignCenter,
    AlignJustify,
    AlignLeft,
    AlignRight,
    CaseLower,
    CaseSensitive,
    CaseUpper,
    Monitor,
    Smartphone,
    Tablet,
} from 'lucide-react';

import { type StyleGroup, styleGroups, type StyleProperty } from '@/blocks/define';
import { useTokens } from '@/blocks/tokens-context';
import { Accordion, AccordionItem } from '@/components/ui/accordion';
import { SegmentedControl } from '@/components/ui/segmented-control';

import type { Device } from './responsive';
import {
    bind,
    BoxControl,
    type Binding,
    ColorControl,
    ControlLabel,
    LengthControl,
    type LengthOptions,
    SelectControl,
    type StyleTarget,
} from './style-controls';

const fontSize: LengthOptions = {
    units: ['px', 'rem', 'em', 'vw'],
    ranges: { px: [8, 160, 1], rem: [0.5, 10, 0.125], em: [0.5, 10, 0.125], vw: [1, 20, 0.5] },
    tokens: ['type'],
};
const lineHeight: LengthOptions = { units: [], ranges: { '': [0.8, 3, 0.05] } };
const letterSpacing: LengthOptions = { units: ['em', 'px'], ranges: { em: [-0.1, 0.5, 0.005], px: [-5, 20, 0.5] } };
const widths: LengthOptions = {
    units: ['%', 'px', 'rem', 'vw'],
    ranges: { '%': [0, 100, 1], px: [0, 1600, 1], rem: [0, 100, 0.5], vw: [0, 100, 1] },
    tokens: ['container'],
};
const heights: LengthOptions = {
    units: ['px', 'vh', 'rem'],
    ranges: { px: [0, 1200, 1], vh: [0, 100, 1], rem: [0, 80, 0.5] },
};
const opacity: LengthOptions = { units: [], ranges: { '': [0, 1, 0.01] } };

const weights = [
    ['300', 'Light'],
    ['400', 'Regular'],
    ['500', 'Medium'],
    ['600', 'Semibold'],
    ['700', 'Bold'],
    ['800', 'Extra bold'],
    ['900', 'Black'],
].map(([value, label]) => ({ value: value ?? '', label: `${label} · ${value}` }));

const tokenOptions = (group: string, names: string[]) =>
    names.map((name) => ({ value: `token:${group}.${name}`, label: name.charAt(0).toUpperCase() + name.slice(1) }));

/** Which style properties each group edits, to mark groups that have values. */
const groupProperties: Record<StyleGroup, StyleProperty[]> = {
    typography: ['fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'textAlign', 'textTransform'],
    colour: ['color', 'backgroundColor', 'backgroundImage'],
    spacing: ['padding', 'margin'],
    size: ['width', 'maxWidth', 'height', 'minHeight'],
    border: ['borderStyle', 'borderWidth', 'borderColor', 'borderRadius', 'boxShadow'],
    effects: ['opacity'],
};

type StyleTabProps = Omit<StyleTarget, 'state'> & {
    /** The sections that suit the block; see `styles` in its definition. */
    groups?: readonly StyleGroup[];
    state: StyleTarget['state'];
    onState: (state: StyleTarget['state']) => void;
    onDevice: (device: Device) => void;
};

/**
 * Visual controls for the common style properties, grouped like a page builder. Values apply to the device
 * being previewed, and to the hover state when it is chosen. Everything else is under Advanced.
 */
export function StyleTab({ groups = styleGroups, onState, onDevice, ...target }: StyleTabProps) {
    const tokens = useTokens();
    const b = (property: StyleProperty) => bind(target, property);
    const shown = styleGroups.filter((group) => groups.includes(group));
    const marker = (group: StyleGroup) => (
        <Marker show={groupProperties[group].some((property) => b(property).value !== undefined)} />
    );

    return (
        <div>
            <div className="grid gap-2 border-b px-4 py-3">
                <div className="flex items-center gap-2">
                    <SegmentedControl
                        label="State"
                        value={target.state}
                        onValueChange={(state) => state && onState(state)}
                        options={[
                            { value: 'normal', label: 'Normal' },
                            { value: 'hover', label: 'Hover' },
                        ]}
                        className="flex-1"
                    />
                    <SegmentedControl
                        label="Device"
                        iconOnly
                        value={target.device}
                        onValueChange={(device) => device && onDevice(device)}
                        options={[
                            { value: 'desktop', label: 'Desktop', icon: Monitor },
                            { value: 'tablet', label: 'Tablet', icon: Tablet },
                            { value: 'mobile', label: 'Mobile', icon: Smartphone },
                        ]}
                    />
                </div>
                <p className="text-xs text-muted-foreground">
                    {target.state === 'hover'
                        ? 'Changes apply while the pointer is over the block.'
                        : target.device === 'desktop'
                          ? 'Changes apply on every screen size unless tablet or mobile set their own.'
                          : `Changes apply on ${target.device} and smaller, overriding the larger sizes.`}
                </p>
            </div>

            <Accordion type="multiple" defaultValue={shown.slice(0, 1)}>
                {shown.includes('typography') && (
                    <AccordionItem value="typography" title="Typography" aside={marker('typography')}>
                        <SelectControl
                            label="Font"
                            binding={b('fontFamily')}
                            options={tokenOptions('font', Object.keys(tokens.fonts))}
                        />
                        <LengthControl label="Size" property="fontSize" binding={b('fontSize')} options={fontSize} />
                        <SelectControl label="Weight" binding={b('fontWeight')} options={weights} numeric />
                        <LengthControl
                            label="Line height"
                            property="lineHeight"
                            binding={b('lineHeight')}
                            options={lineHeight}
                        />
                        <LengthControl
                            label="Letter spacing"
                            property="letterSpacing"
                            binding={b('letterSpacing')}
                            options={letterSpacing}
                        />
                        <div className="grid grid-cols-2 gap-3">
                            <Choice
                                label="Align"
                                binding={b('textAlign')}
                                options={[
                                    { value: 'left', label: 'Left', icon: AlignLeft },
                                    { value: 'center', label: 'Centre', icon: AlignCenter },
                                    { value: 'right', label: 'Right', icon: AlignRight },
                                    { value: 'justify', label: 'Justify', icon: AlignJustify },
                                ]}
                            />
                            <Choice
                                label="Case"
                                binding={b('textTransform')}
                                options={[
                                    { value: 'capitalize', label: 'Capitalise', icon: CaseSensitive },
                                    { value: 'uppercase', label: 'Uppercase', icon: CaseUpper },
                                    { value: 'lowercase', label: 'Lowercase', icon: CaseLower },
                                ]}
                            />
                        </div>
                    </AccordionItem>
                )}

                {shown.includes('colour') && (
                    <AccordionItem value="colour" title="Colour" aside={marker('colour')}>
                        <ColorControl label="Colour" binding={b('color')} />
                        <ColorControl label="Background" binding={b('backgroundColor')} />
                        <SelectControl
                            label="Background gradient"
                            binding={b('backgroundImage')}
                            options={tokenOptions('gradient', Object.keys(tokens.gradient))}
                        />
                    </AccordionItem>
                )}

                {shown.includes('spacing') && (
                    <AccordionItem value="spacing" title="Spacing" aside={marker('spacing')}>
                        <BoxControl
                            label="Padding"
                            property="padding"
                            binding={b('padding')}
                            units={['px', 'rem', 'em', '%']}
                            tokenGroup="spacing"
                        />
                        <BoxControl
                            label="Margin"
                            property="margin"
                            binding={b('margin')}
                            units={['px', 'rem', 'em', '%']}
                            tokenGroup="spacing"
                        />
                    </AccordionItem>
                )}

                {shown.includes('size') && (
                    <AccordionItem value="size" title="Size" aside={marker('size')}>
                        <LengthControl label="Width" property="width" binding={b('width')} options={widths} />
                        <LengthControl label="Max width" property="maxWidth" binding={b('maxWidth')} options={widths} />
                        <LengthControl label="Height" property="height" binding={b('height')} options={heights} />
                        <LengthControl
                            label="Min height"
                            property="minHeight"
                            binding={b('minHeight')}
                            options={heights}
                        />
                    </AccordionItem>
                )}

                {shown.includes('border') && (
                    <AccordionItem value="border" title="Border" aside={marker('border')}>
                        <SelectControl
                            label="Style"
                            binding={b('borderStyle')}
                            options={['none', 'solid', 'dashed', 'dotted', 'double'].map((value) => ({
                                value,
                                label: value.charAt(0).toUpperCase() + value.slice(1),
                            }))}
                        />
                        <BoxControl label="Width" property="borderWidth" binding={b('borderWidth')} units={['px']} />
                        <ColorControl label="Colour" binding={b('borderColor')} />
                        <BoxControl
                            label="Radius"
                            property="borderRadius"
                            binding={b('borderRadius')}
                            sides={['TL', 'TR', 'BR', 'BL']}
                            units={['px', 'rem', '%']}
                            tokenGroup="radius"
                        />
                        <SelectControl
                            label="Shadow"
                            binding={b('boxShadow')}
                            options={[
                                { value: 'none', label: 'None' },
                                ...tokenOptions('shadow', Object.keys(tokens.shadow)),
                            ]}
                        />
                    </AccordionItem>
                )}

                {shown.includes('effects') && (
                    <AccordionItem value="effects" title="Effects" aside={marker('effects')}>
                        <LengthControl label="Opacity" property="opacity" binding={b('opacity')} options={opacity} />
                    </AccordionItem>
                )}
            </Accordion>
        </div>
    );
}

function Marker({ show }: { show: boolean }) {
    return show ? <span className="size-1.5 rounded-full bg-primary" aria-label="Has values" /> : null;
}

function Choice<Value extends string>({
    label,
    binding,
    options,
}: {
    label: string;
    binding: Binding;
    options: { value: Value; label: string; icon: typeof AlignLeft }[];
}) {
    return (
        <div className="grid gap-1">
            <ControlLabel label={label} binding={binding} />
            <SegmentedControl
                label={label}
                iconOnly
                deselectable
                value={binding.value === undefined ? '' : (String(binding.value) as Value)}
                onValueChange={(value) => binding.set(value || undefined)}
                options={options}
                className="w-full"
            />
        </div>
    );
}
