import { X } from 'lucide-react';
import { useId } from 'react';

import { defaultTokens, fluidSize, type Tokens } from '@/blocks/tokens';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

import { EffectsEditor } from './effects-editor';
import { FontEditor } from './font-editor';
import {
    AddName,
    ColourInput,
    type ErrorAt,
    FieldError,
    inOrder,
    NumberInput,
    safeCss,
    Swatch,
    TokenGroup,
} from './token-fields';

type Props = {
    tokens: Tokens;
    onChange: (tokens: Tokens) => void;
    error: ErrorAt;
};

const required = (names: Record<string, unknown>) => Object.keys(names);
const requiredColours = required(defaultTokens.schemes.light ?? {});

/** The theme's tokens, grouped the way people reach for them. */
export function TokenEditor({ tokens, onChange, error }: Props) {
    const edit = (change: (draft: Tokens) => void) => {
        const next = structuredClone(tokens);
        change(next);
        onChange(next);
    };

    const group = (name: 'spacing' | 'radius' | 'shadow' | 'gradient' | 'container' | 'duration' | 'easing') => ({
        group: name,
        values: tokens[name],
        required: required(defaultTokens[name]),
        error,
        onChange: (values: Record<string, string>) => edit((draft) => void (draft[name] = values)),
    });

    return (
        <Tabs defaultValue="colours">
            <TabsList className="overflow-x-auto">
                <TabsTrigger value="colours">Colours</TabsTrigger>
                <TabsTrigger value="typography">Typography</TabsTrigger>
                <TabsTrigger value="spacing">Spacing</TabsTrigger>
                <TabsTrigger value="shape">Shape</TabsTrigger>
                <TabsTrigger value="layout">Layout</TabsTrigger>
                <TabsTrigger value="effects">Effects</TabsTrigger>
            </TabsList>

            <TabsContent value="colours" className="mt-4 grid gap-4">
                <Colours tokens={tokens} edit={edit} error={error} />
            </TabsContent>

            <TabsContent value="typography" className="mt-4 grid gap-4">
                <Typography tokens={tokens} edit={edit} error={error} />
            </TabsContent>

            <TabsContent value="spacing" className="mt-4 grid gap-4">
                <Section title="Spacing" description="Gaps, padding and the height of a page section.">
                    <TokenGroup
                        {...group('spacing')}
                        preview={(value) => (
                            <span className="block w-10 overflow-hidden">
                                <span
                                    className="block h-2 rounded-sm bg-primary/40"
                                    style={{ width: safeCss(value) }}
                                />
                            </span>
                        )}
                    />
                </Section>
            </TabsContent>

            <TabsContent value="shape" className="mt-4 grid gap-4">
                <Section title="Corner radius">
                    <TokenGroup
                        {...group('radius')}
                        preview={(value) => <Swatch style={{ borderRadius: safeCss(value) }} />}
                    />
                </Section>
                <Section title="Shadows">
                    <TokenGroup
                        {...group('shadow')}
                        preview={(value) => <Swatch className="bg-surface" style={{ boxShadow: safeCss(value) }} />}
                    />
                </Section>
            </TabsContent>

            <TabsContent value="layout" className="mt-4 grid gap-4">
                <Section title="Content widths" description="How wide a container lets its content grow.">
                    <TokenGroup {...group('container')} />
                </Section>
                <Section
                    title="Breakpoints"
                    description="Where styles change for larger screens. Each is wider than the one before."
                >
                    <div className="grid gap-3">
                        {(['sm', 'md', 'lg', 'xl'] as const).map((name) => (
                            <div key={name}>
                                <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-2">
                                    <label htmlFor={`breakpoint-${name}`} className="font-mono text-[13px]">
                                        {name}
                                    </label>
                                    <Input
                                        id={`breakpoint-${name}`}
                                        value={tokens.breakpoints[name]}
                                        spellCheck={false}
                                        aria-invalid={Boolean(error('breakpoints', name))}
                                        className="font-mono text-[13px]"
                                        onChange={(event) =>
                                            edit((draft) => void (draft.breakpoints[name] = event.target.value))
                                        }
                                    />
                                </div>
                                <FieldError message={error('breakpoints', name)} />
                            </div>
                        ))}
                    </div>
                </Section>
            </TabsContent>

            <TabsContent value="effects" className="mt-4 grid gap-4">
                <Section title="Gradients" description="Backgrounds for sections and blocks.">
                    <TokenGroup
                        {...group('gradient')}
                        preview={(value) => (
                            <Swatch
                                className="w-10"
                                style={{ backgroundImage: safeCss(withSchemeColours(value, tokens)) }}
                            />
                        )}
                    />
                </Section>
                <Section title="Durations" description="How long transitions and animations take.">
                    <TokenGroup {...group('duration')} />
                </Section>
                <Section title="Easings" description="The pace of a transition or animation.">
                    <TokenGroup {...group('easing')} />
                </Section>
                <Section
                    title="Effect presets"
                    description="Named animations that blocks can use: as they scroll into view, as the page scrolls past, or on hover. People who ask for less motion don't get them."
                >
                    <EffectsEditor tokens={tokens} edit={edit} error={error} />
                </Section>
            </TabsContent>
        </Tabs>
    );
}

/** Gradients refer to colours as `var(--color-name)`, which the admin doesn't define, so show them from the light scheme. */
function withSchemeColours(value: string, tokens: Tokens) {
    return value.replace(
        /var\(--color-([a-z0-9-]+)\)/g,
        (_, name: string) => tokens.schemes.light?.[name] ?? 'transparent',
    );
}

type SectionProps = { tokens: Tokens; edit: (change: (draft: Tokens) => void) => void; error: ErrorAt };

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
    return (
        <Card>
            <CardHeader>
                <CardTitle>{title}</CardTitle>
                {description && <CardDescription>{description}</CardDescription>}
            </CardHeader>
            <CardContent className="pt-0">{children}</CardContent>
        </Card>
    );
}

function Colours({ tokens, edit, error }: SectionProps) {
    const schemeNames = [
        'light',
        ...Object.keys(tokens.schemes)
            .filter((name) => name !== 'light')
            .sort(),
    ];
    // Every colour any scheme has, so one that a scheme is missing can still be seen and filled in...
    const colours = inOrder(
        [...new Set(Object.values(tokens.schemes).flatMap((scheme) => Object.keys(scheme)))].map(
            (name) => [name, 0] as [string, number],
        ),
        requiredColours,
    ).map(([name]) => name);

    return (
        <>
            <Section
                title="Colours"
                description="Each colour has a value in every scheme. Blocks use them by name, so a change reaches everything that does."
            >
                <div className="grid gap-5">
                    {colours.map((colour) => (
                        <fieldset key={colour} className="grid gap-2">
                            <legend className="mb-1 flex w-full items-center justify-between">
                                <span className="font-mono text-[13px] font-medium">{colour}</span>
                                {!requiredColours.includes(colour) && (
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        onClick={() =>
                                            edit((draft) => {
                                                for (const scheme of Object.values(draft.schemes)) {
                                                    delete scheme[colour];
                                                }
                                            })
                                        }
                                    >
                                        <X />
                                        Remove
                                    </Button>
                                )}
                            </legend>
                            <div className="grid gap-3 sm:grid-cols-2">
                                {schemeNames.map((scheme) => (
                                    <div key={scheme}>
                                        <ColourInput
                                            label={`${colour} in ${scheme}`}
                                            value={tokens.schemes[scheme]?.[colour] ?? ''}
                                            invalid={Boolean(error('schemes', scheme, colour))}
                                            onChange={(value) =>
                                                edit((draft) => void (draft.schemes[scheme]![colour] = value))
                                            }
                                        />
                                        <p className="mt-1 text-xs text-muted-foreground">{scheme}</p>
                                        <FieldError message={error('schemes', scheme, colour)} />
                                    </div>
                                ))}
                            </div>
                        </fieldset>
                    ))}
                    <AddName
                        label="New colour"
                        taken={colours}
                        onAdd={(name) =>
                            edit((draft) => {
                                for (const scheme of Object.values(draft.schemes)) {
                                    scheme[name] = '#808080';
                                }
                            })
                        }
                    />
                </div>
            </Section>

            <Section
                title="Colour schemes"
                description="A section can switch to another scheme, such as a dark band inside a light page. Light is the default."
            >
                <div className="grid gap-3">
                    <ul className="flex flex-wrap gap-2">
                        {schemeNames.map((scheme) => (
                            <li
                                key={scheme}
                                className="inline-flex h-8 items-center gap-1 rounded-full border bg-muted/50 pr-1 pl-3 font-mono text-[13px]"
                            >
                                {scheme}
                                {scheme === 'light' ? (
                                    <span className="mr-2 text-xs text-muted-foreground">default</span>
                                ) : (
                                    <button
                                        type="button"
                                        aria-label={`Remove the ${scheme} scheme`}
                                        className="inline-flex size-6 cursor-pointer items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                                        onClick={() => edit((draft) => void delete draft.schemes[scheme])}
                                    >
                                        <X className="size-3.5" />
                                    </button>
                                )}
                            </li>
                        ))}
                    </ul>
                    <AddName
                        label="New scheme"
                        taken={schemeNames}
                        onAdd={(name) => edit((draft) => void (draft.schemes[name] = { ...draft.schemes.light }))}
                    />
                    <p className="text-[13px] text-muted-foreground">A new scheme starts as a copy of light.</p>
                </div>
            </Section>
        </>
    );
}

function Typography({ tokens, edit, error }: SectionProps) {
    const id = useId();
    const { type } = tokens;
    const requiredSteps = required(defaultTokens.type.steps);

    const pair = (key: 'base' | 'ratio', index: 0 | 1, value: number) =>
        edit((draft) => void (draft.type[key][index] = value));

    return (
        <>
            <Section
                title="Fonts"
                description="Each font lists fallbacks, tried in order, and can use a .woff2 or .woff file from the media library. The site serves its own files, with no third-party font requests."
            >
                <FontEditor
                    fonts={tokens.fonts}
                    required={required(defaultTokens.fonts)}
                    error={error}
                    onChange={(fonts) => edit((draft) => void (draft.fonts = fonts))}
                />
            </Section>

            <Section
                title="Type scale"
                description="Sizes grow smoothly from the smallest viewport to the largest. Each step is the base size times the ratio, so every size stays in proportion."
            >
                <div className="grid gap-4">
                    <div className="grid grid-cols-2 gap-3">
                        <Field label="Smallest viewport (px)" error={error('type', 'fluid')}>
                            {(control) => (
                                <NumberInput
                                    {...control}
                                    value={type.fluid.min_vw}
                                    onChange={(value) => edit((draft) => void (draft.type.fluid.min_vw = value))}
                                />
                            )}
                        </Field>
                        <Field label="Largest viewport (px)">
                            {(control) => (
                                <NumberInput
                                    {...control}
                                    value={type.fluid.max_vw}
                                    onChange={(value) => edit((draft) => void (draft.type.fluid.max_vw = value))}
                                />
                            )}
                        </Field>
                        <Field label="Base size, smallest (rem)" error={error('type', 'base')}>
                            {(control) => (
                                <NumberInput
                                    {...control}
                                    value={type.base[0]}
                                    onChange={(value) => pair('base', 0, value)}
                                />
                            )}
                        </Field>
                        <Field label="Base size, largest (rem)">
                            {(control) => (
                                <NumberInput
                                    {...control}
                                    value={type.base[1]}
                                    onChange={(value) => pair('base', 1, value)}
                                />
                            )}
                        </Field>
                        <Field label="Ratio, smallest" error={error('type', 'ratio')}>
                            {(control) => (
                                <NumberInput
                                    {...control}
                                    value={type.ratio[0]}
                                    onChange={(value) => pair('ratio', 0, value)}
                                />
                            )}
                        </Field>
                        <Field label="Ratio, largest">
                            {(control) => (
                                <NumberInput
                                    {...control}
                                    value={type.ratio[1]}
                                    onChange={(value) => pair('ratio', 1, value)}
                                />
                            )}
                        </Field>
                    </div>

                    <div className="grid gap-3">
                        <p className="text-sm font-medium">Steps</p>
                        {inOrder(Object.entries(type.steps), requiredSteps).map(([name, step]) => (
                            <div key={name}>
                                <div className="grid grid-cols-[6.5rem_5rem_minmax(0,1fr)_2rem] items-center gap-2">
                                    <label htmlFor={`${id}-${name}`} className="truncate font-mono text-[13px]">
                                        {name}
                                    </label>
                                    <NumberInput
                                        id={`${id}-${name}`}
                                        value={step}
                                        invalid={Boolean(error('type', 'steps', name))}
                                        onChange={(value) => edit((draft) => void (draft.type.steps[name] = value))}
                                    />
                                    <span
                                        className="truncate font-mono text-xs text-muted-foreground"
                                        title={fluidSize(step, type)}
                                    >
                                        {fluidSize(step, type)}
                                    </span>
                                    {requiredSteps.includes(name) ? (
                                        <span />
                                    ) : (
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            aria-label={`Remove ${name}`}
                                            className="size-8"
                                            onClick={() => edit((draft) => void delete draft.type.steps[name])}
                                        >
                                            <X />
                                        </Button>
                                    )}
                                </div>
                                <FieldError message={error('type', 'steps', name)} />
                            </div>
                        ))}
                        <AddName
                            label="New step"
                            taken={Object.keys(type.steps)}
                            onAdd={(name) => edit((draft) => void (draft.type.steps[name] = 0))}
                        />
                    </div>
                </div>
            </Section>
        </>
    );
}
