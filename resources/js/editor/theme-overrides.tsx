import { X } from 'lucide-react';

import type { ThemeOverrides } from '@/blocks/tokens';
import { useTokens } from '@/blocks/tokens-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { ColourInput } from '@/theme/token-fields';

type Simple = 'spacing' | 'radius' | 'shadow' | 'gradient' | 'container' | 'duration' | 'easing';

const simpleGroups: { group: Simple; label: string }[] = [
    { group: 'spacing', label: 'Spacing' },
    { group: 'radius', label: 'Corner radius' },
    { group: 'shadow', label: 'Shadows' },
    { group: 'gradient', label: 'Gradients' },
    { group: 'container', label: 'Content widths' },
    { group: 'duration', label: 'Durations' },
    { group: 'easing', label: 'Easings' },
];

/** What an override is called: `color:primary`, `font:heading`, `spacing:section`. */
type Pick = `${'color' | 'font' | Simple}:${string}`;

const without = <Value,>(values: Record<string, Value>, name: string) =>
    Object.fromEntries(Object.entries(values).filter(([key]) => key !== name));

/** Drops what is empty, so a page or block with no overrides keeps no `theme` at all. */
function tidy(overrides: ThemeOverrides): ThemeOverrides | undefined {
    const kept = Object.fromEntries(
        Object.entries(overrides).filter(([, value]) => value !== undefined && Object.keys(value).length > 0),
    ) as ThemeOverrides;

    return Object.keys(kept).length > 0 ? kept : undefined;
}

/** The colours overridden in any scheme. */
const colourNames = (overrides: ThemeOverrides) =>
    [...new Set(Object.values(overrides.schemes ?? {}).flatMap((colours) => Object.keys(colours)))].sort();

/**
 * Token overrides for a page or a section: only the tokens that change for what is inside it. Everything else
 * follows the site's theme, which the new value is shown against.
 */
export function ThemeOverridesEditor({
    value,
    onChange,
    problems,
}: {
    value: ThemeOverrides | undefined;
    onChange: (value: ThemeOverrides | undefined) => void;
    problems: { path: string; message: string }[];
}) {
    const tokens = useTokens();
    const overrides = value ?? {};
    const schemeNames = [
        'light',
        ...Object.keys(tokens.schemes)
            .filter((name) => name !== 'light')
            .sort(),
    ];

    const set = (change: ThemeOverrides) => onChange(tidy({ ...overrides, ...change }));

    const add = (pick: Pick) => {
        const [group, name] = pick.split(':') as ['color' | 'font' | Simple, string];

        if (group === 'color') {
            const schemes = { ...overrides.schemes };
            for (const scheme of schemeNames) {
                schemes[scheme] = { ...schemes[scheme], [name]: tokens.schemes[scheme]?.[name] ?? '#808080' };
            }
            set({ schemes });
        } else if (group === 'font') {
            set({ fonts: { ...overrides.fonts, [name]: { stack: tokens.fonts[name]?.stack ?? '' } } });
        } else {
            set({ [group]: { ...overrides[group], [name]: tokens[group][name] ?? '' } });
        }
    };

    const options = [
        {
            label: 'Colours',
            picks: Object.keys(tokens.schemes.light ?? {})
                .filter((name) => !colourNames(overrides).includes(name))
                .map((name) => `color:${name}` as Pick),
        },
        {
            label: 'Fonts',
            picks: Object.keys(tokens.fonts)
                .filter((name) => !overrides.fonts?.[name])
                .map((name) => `font:${name}` as Pick),
        },
        ...simpleGroups.map(({ group, label }) => ({
            label,
            picks: Object.keys(tokens[group])
                .filter((name) => !overrides[group]?.[name])
                .map((name) => `${group}:${name}` as Pick),
        })),
    ].filter((option) => option.picks.length > 0);

    const problemAt = (...path: string[]) => problems.find((problem) => problem.path === path.join('.'))?.message;
    const rows =
        colourNames(overrides).length +
        Object.keys(overrides.fonts ?? {}).length +
        simpleGroups.reduce((count, { group }) => count + Object.keys(overrides[group] ?? {}).length, 0);

    return (
        <div className="grid gap-3">
            {colourNames(overrides).map((name) => (
                <Row
                    key={`color:${name}`}
                    label={`${name} colour`}
                    onRemove={() =>
                        set({
                            schemes: Object.fromEntries(
                                Object.entries(overrides.schemes ?? {}).map(([scheme, colours]) => [
                                    scheme,
                                    without(colours, name),
                                ]),
                            ),
                        })
                    }
                >
                    <div className="grid gap-2">
                        {schemeNames.map((scheme) => (
                            <div key={scheme}>
                                <ColourInput
                                    label={`${name} in ${scheme}`}
                                    value={overrides.schemes?.[scheme]?.[name] ?? tokens.schemes[scheme]?.[name] ?? ''}
                                    invalid={Boolean(problemAt('schemes', scheme, name))}
                                    onChange={(next) =>
                                        set({
                                            schemes: {
                                                ...overrides.schemes,
                                                [scheme]: { ...overrides.schemes?.[scheme], [name]: next },
                                            },
                                        })
                                    }
                                />
                                <p className="mt-0.5 text-xs text-muted-foreground">{scheme}</p>
                                <Problem message={problemAt('schemes', scheme, name)} />
                            </div>
                        ))}
                    </div>
                </Row>
            ))}

            {Object.entries(overrides.fonts ?? {}).map(([name, font]) => (
                <Row
                    key={`font:${name}`}
                    label={`${name} font`}
                    onRemove={() => set({ fonts: without(overrides.fonts ?? {}, name) })}
                >
                    <Input
                        value={font.stack}
                        aria-label={`${name} font`}
                        aria-invalid={Boolean(problemAt('fonts', name, 'stack'))}
                        spellCheck={false}
                        className="font-mono text-[13px]"
                        onChange={(event) =>
                            set({ fonts: { ...overrides.fonts, [name]: { stack: event.target.value } } })
                        }
                    />
                    <Problem message={problemAt('fonts', name, 'stack')} />
                    <SiteValue>{tokens.fonts[name]?.stack}</SiteValue>
                </Row>
            ))}

            {simpleGroups.flatMap(({ group, label }) =>
                Object.entries(overrides[group] ?? {}).map(([name, current]) => (
                    <Row
                        key={`${group}:${name}`}
                        label={`${name} · ${label.toLowerCase()}`}
                        onRemove={() => set({ [group]: without(overrides[group] ?? {}, name) })}
                    >
                        <Input
                            value={current}
                            aria-label={`${name} ${label.toLowerCase()}`}
                            aria-invalid={Boolean(problemAt(group, name))}
                            spellCheck={false}
                            className="font-mono text-[13px]"
                            onChange={(event) => set({ [group]: { ...overrides[group], [name]: event.target.value } })}
                        />
                        <Problem message={problemAt(group, name)} />
                        <SiteValue>{tokens[group][name]}</SiteValue>
                    </Row>
                )),
            )}

            {overrides.type && (
                <Row label="Type scale" onRemove={() => set({ type: undefined })}>
                    <p className="text-[13px] text-muted-foreground">
                        Changed outside the editor. Remove it to follow the site's scale.
                    </p>
                </Row>
            )}

            {rows === 0 && !overrides.type && (
                <p className="text-[13px] text-muted-foreground">Following the site's theme.</p>
            )}
            {problems
                .filter((problem) => problem.path === '' || problem.path.split('.').length < 2)
                .map((problem) => (
                    <Problem key={problem.path + problem.message} message={problem.message} />
                ))}

            {options.length > 0 && (
                <Select
                    aria-label="Override a token"
                    value=""
                    onChange={(event) => event.target.value && add(event.target.value as Pick)}
                >
                    <option value="">Override a token…</option>
                    {options.map((option) => (
                        <optgroup key={option.label} label={option.label}>
                            {option.picks.map((pick) => (
                                <option key={pick} value={pick}>
                                    {pick.split(':')[1]}
                                </option>
                            ))}
                        </optgroup>
                    ))}
                </Select>
            )}
        </div>
    );
}

function Row({ label, onRemove, children }: { label: string; onRemove: () => void; children: React.ReactNode }) {
    return (
        <div className="grid gap-1.5 rounded-lg border bg-muted/30 p-2.5">
            <div className="flex items-center justify-between">
                <span className="font-mono text-[13px] font-medium">{label}</span>
                <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Stop overriding ${label}`}
                    className="size-7"
                    onClick={onRemove}
                >
                    <X />
                </Button>
            </div>
            {children}
        </div>
    );
}

function SiteValue({ children }: { children: string | undefined }) {
    return children ? (
        <p className="truncate font-mono text-xs text-muted-foreground" title={children}>
            Site: {children}
        </p>
    ) : null;
}

function Problem({ message }: { message: string | undefined }) {
    return message ? <p className="text-[13px] text-destructive">{message}</p> : null;
}
