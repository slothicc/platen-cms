import { CircleAlert, Plus, X } from 'lucide-react';
import { useId, useState } from 'react';

import type { StyleKey, StyleObject, StyleProperty, StyleRules } from '@/blocks/define';
import { styleKeys, styleProperties } from '@/blocks/define';
import { resolveValue } from '@/blocks/style';
import { defaultTokens } from '@/blocks/tokens';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { cn } from '@/lib/utils';

import { humanize } from './fields';

const keyLabels: Record<StyleKey, string> = {
    base: 'All sizes',
    sm: 'Small screens and up (640px)',
    md: 'Tablets and up (768px)',
    lg: 'Laptops and up (1024px)',
    xl: 'Wide screens and up (1280px)',
    hover: 'On hover',
    'focus-visible': 'On keyboard focus',
    'reduced-motion': 'With reduced motion',
};

const tokens = {
    color: Object.keys(defaultTokens.schemes.light ?? {}),
    spacing: Object.keys(defaultTokens.spacing),
    type: Object.keys(defaultTokens.typeSteps),
    font: Object.keys(defaultTokens.fonts),
    radius: Object.keys(defaultTokens.radius),
    shadow: Object.keys(defaultTokens.shadow),
    gradient: Object.keys(defaultTokens.gradient),
    container: Object.keys(defaultTokens.container),
    duration: Object.keys(defaultTokens.duration),
    easing: Object.keys(defaultTokens.easing),
};

/** Theme values that suit a property, offered as suggestions. */
function suggestionsFor(property: string): string[] {
    const groups: (keyof typeof tokens)[] = [];

    if (/color|fill|stroke/i.test(property)) groups.push('color');
    if (/^(padding|margin|gap|rowGap|columnGap|inset|top|right|bottom|left)/.test(property)) groups.push('spacing');
    if (/width|height|basis/i.test(property)) groups.push('container', 'spacing');
    if (property === 'fontSize') groups.push('type');
    if (property === 'fontFamily') groups.push('font');
    if (/radius/i.test(property)) groups.push('radius');
    if (property === 'boxShadow') groups.push('shadow');
    if (property === 'backgroundImage' || property === 'background') groups.push('gradient', 'color');
    if (/duration|delay/i.test(property)) groups.push('duration');
    if (/timingFunction/i.test(property)) groups.push('easing');

    return groups.flatMap((group) => tokens[group].map((name) => `token:${group}.${name}`));
}

type StylePanelProps = {
    style: StyleObject | undefined;
    onChange: (style: StyleObject | undefined, key: string) => void;
    scope: string;
};

/**
 * Edits a block's style object: CSS properties per screen size and state, using theme values where they fit.
 * The block's variant and own styling still apply underneath.
 */
export function StylePanel({ style, onChange, scope }: StylePanelProps) {
    const [key, setKey] = useState<StyleKey>('base');
    const rules: StyleRules = style?.[key] ?? {};
    const id = useId();

    const setRules = (next: StyleRules, change: string) => {
        const updated: StyleObject = { ...style, [key]: next };
        if (Object.keys(next).length === 0) {
            delete updated[key];
        }
        onChange(Object.keys(updated).length > 0 ? updated : undefined, `${scope}.${key}.${change}`);
    };

    const setRule = (property: StyleProperty, value: string | undefined) => {
        const next = { ...rules };
        if (value === undefined) {
            delete next[property];
        } else {
            const number = Number(value);
            next[property] =
                value.trim() !== '' && Number.isFinite(number) && resolveValue(property, number) !== null
                    ? number
                    : value;
        }
        setRules(next, property);
    };

    const unused = styleProperties.filter((property) => !(property in rules));

    return (
        <div className="grid gap-4">
            <div className="grid gap-1.5">
                <label htmlFor={`${id}-key`} className="text-[13px] font-medium">
                    Applies to
                </label>
                <Select id={`${id}-key`} value={key} onChange={(event) => setKey(event.target.value as StyleKey)}>
                    {styleKeys.map((styleKey) => (
                        <option key={styleKey} value={styleKey}>
                            {keyLabels[styleKey]}
                            {style?.[styleKey] ? ` · ${Object.keys(style[styleKey] ?? {}).length}` : ''}
                        </option>
                    ))}
                </Select>
            </div>

            {Object.keys(rules).length === 0 ? (
                <p className="rounded-lg border border-dashed px-3 py-4 text-center text-[13px] text-muted-foreground">
                    No styles here yet. The block's own styling applies.
                </p>
            ) : (
                <div className="grid gap-2">
                    {(Object.entries(rules) as [StyleProperty, string | number][]).map(([property, value]) => (
                        <Rule
                            key={`${key}-${property}`}
                            property={property}
                            value={value}
                            onChange={(next) => setRule(property, next)}
                        />
                    ))}
                </div>
            )}

            <AddProperty properties={unused} onAdd={(property) => setRule(property, '')} />
        </div>
    );
}

function Rule({
    property,
    value,
    onChange,
}: {
    property: StyleProperty;
    value: string | number;
    onChange: (value: string | undefined) => void;
}) {
    const id = useId();
    const text = String(value);
    const valid = text === '' || resolveValue(property, value) !== null;
    const suggestions = suggestionsFor(property);

    return (
        <div className="grid gap-1">
            <div className="flex items-center justify-between">
                <label htmlFor={id} className="text-[13px] text-muted-foreground">
                    {humanize(property)}
                </label>
                <button
                    type="button"
                    aria-label={`Remove ${humanize(property).toLowerCase()}`}
                    onClick={() => onChange(undefined)}
                    className="inline-flex size-6 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                    <X className="size-3.5" />
                </button>
            </div>
            <div className="relative">
                <Input
                    id={id}
                    autoFocus={text === ''}
                    value={text}
                    list={suggestions.length > 0 ? `${id}-tokens` : undefined}
                    onChange={(event) => onChange(event.target.value)}
                    aria-invalid={!valid}
                    placeholder={suggestions[0] ?? 'A CSS value'}
                    className={cn('h-8 font-mono text-[13px]', !valid && 'pr-8')}
                    spellCheck={false}
                />
                {!valid && (
                    <CircleAlert
                        className="absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-destructive"
                        aria-label="This value can't be used"
                    />
                )}
            </div>
            {suggestions.length > 0 && (
                <datalist id={`${id}-tokens`}>
                    {suggestions.map((suggestion) => (
                        <option key={suggestion} value={suggestion} />
                    ))}
                </datalist>
            )}
        </div>
    );
}

function AddProperty({
    properties,
    onAdd,
}: {
    properties: readonly StyleProperty[];
    onAdd: (property: StyleProperty) => void;
}) {
    const [adding, setAdding] = useState(false);
    const [query, setQuery] = useState('');
    const id = useId();

    if (!adding) {
        return (
            <Button size="sm" variant="outline" onClick={() => setAdding(true)} className="justify-self-start">
                <Plus />
                Add style
            </Button>
        );
    }

    const match = properties.find((property) => property.toLowerCase() === query.replace(/[\s-]/g, '').toLowerCase());

    return (
        <form
            className="grid gap-1.5"
            onSubmit={(event) => {
                event.preventDefault();
                if (match) {
                    onAdd(match);
                    setAdding(false);
                    setQuery('');
                }
            }}
        >
            <label htmlFor={id} className="text-[13px] font-medium">
                Property
            </label>
            <div className="flex gap-1.5">
                <Input
                    id={id}
                    autoFocus
                    list={`${id}-properties`}
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    onKeyDown={(event) => event.key === 'Escape' && setAdding(false)}
                    placeholder="e.g. paddingBlock"
                    className="h-8 font-mono text-[13px]"
                    spellCheck={false}
                />
                <Button size="sm" type="submit" disabled={!match}>
                    Add
                </Button>
            </div>
            <datalist id={`${id}-properties`}>
                {properties.map((property) => (
                    <option key={property} value={property}>
                        {humanize(property)}
                    </option>
                ))}
            </datalist>
        </form>
    );
}
