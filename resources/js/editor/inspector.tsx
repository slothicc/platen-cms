import { CircleAlert, Paintbrush, SlidersHorizontal, Type } from 'lucide-react';
import { useState } from 'react';

import { isBound } from '@/blocks/binding';
import { isParam } from '@/blocks/patterns';
import { anchorPattern, type BlockDefinition, type StyleObject } from '@/blocks/define';
import type { BlockNode } from '@/blocks/document';
import type { ThemeOverrides } from '@/blocks/tokens';
import { findBlock as findDefinition } from '@/blocks/registry';
import { mergeStyles } from '@/blocks/style';
import { Alert } from '@/components/ui/alert';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

import { blockIcon } from './block-meta';
import type { BindingContext } from './bound-field';
import { blockFields, fieldProblems, humanize } from './fields';
import { useLinkTargets } from './link-picker';
import { PropsForm } from './props-form';
import type { Device } from './responsive';
import { StylePanel } from './style-panel';
import { StyleTab } from './style-tab';
import { EffectsPicker } from './effects-picker';
import { ThemeOverridesEditor } from './theme-overrides';

type InspectorProps = {
    block: BlockNode;
    design: boolean;
    errors: { field: string; message: string }[];
    onProps: (props: Record<string, unknown>, key: string) => void;
    onVariant: (variant: string | undefined) => void;
    onAnchor: (anchor: string | undefined, key: string) => void;
    onStyle: (style: StyleObject | undefined, key: string) => void;
    onTheme: (theme: ThemeOverrides | undefined) => void;
    onEffects: (effects: string[] | undefined) => void;
    /** The page values props can show instead of typed ones. */
    binding: BindingContext;
    device: Device;
    onDevice: (device: Device) => void;
};

export function Inspector({
    block,
    design,
    errors,
    onProps,
    onVariant,
    onAnchor,
    onStyle,
    onTheme,
    onEffects,
    binding,
    device,
    onDevice,
}: InspectorProps) {
    const definition = findDefinition(block.type);
    const Icon = blockIcon(block.type);
    const [state, setState] = useState<'normal' | 'hover'>('normal');

    if (!definition) {
        return (
            <div className="p-4">
                <Alert tone="error">
                    This page uses a “{block.type}” block, which no longer exists. Remove it to save.
                </Alert>
            </div>
        );
    }

    const props = (block.props ?? {}) as Record<string, unknown>;
    // Bound props get their values from the page, so the schema can't judge them here...
    const fromElsewhere = (value: unknown) => isBound(value) || isParam(value);
    const typed = Object.fromEntries(Object.entries(props).filter(([, value]) => !fromElsewhere(value)));
    const fieldErrors = Object.fromEntries(
        Object.entries(fieldProblems(definition.props, typed)).filter(([name]) => !fromElsewhere(props[name])),
    );
    const otherErrors: string[] = [];
    let anchorError: string | undefined;
    for (const { field, message } of errors) {
        if (field.startsWith('props.')) {
            fieldErrors[field.slice('props.'.length)] = message;
        } else if (field === 'anchor') {
            anchorError = message;
        } else {
            otherErrors.push(field ? `${humanize(field.split('.')[0] ?? field)}: ${message}` : message);
        }
    }

    const fields = blockFields(definition);
    const parsed = definition.props.safeParse(typed);
    const variantName = block.variant ?? Object.keys(definition.variants ?? {})[0];
    const defaults = mergeStyles(
        parsed.success ? definition.style?.(parsed.data) : undefined,
        variantName ? definition.variants?.[variantName]?.style : undefined,
    );
    const content = (
        <div className="grid gap-4 p-4">
            {fields.length > 0 ? (
                <PropsForm
                    fields={fields}
                    values={props}
                    errors={fieldErrors}
                    scope={block.id}
                    binding={binding}
                    onChange={(next, key) => onProps(next, key)}
                />
            ) : (
                <p className="text-[13px] text-muted-foreground">This block has no settings of its own.</p>
            )}
        </div>
    );

    return (
        <div className="flex min-h-0 flex-col">
            <div className="flex items-start gap-3 border-b px-4 py-3">
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                    <Icon className="size-4" />
                </span>
                <div className="min-w-0">
                    <h2 className="text-sm font-semibold">{definition.name}</h2>
                    <p className="line-clamp-2 text-[13px] text-muted-foreground">{definition.description}</p>
                </div>
            </div>

            {otherErrors.length > 0 && (
                <div className="px-4 pt-4">
                    <Alert tone="error">
                        <ul className="grid gap-1">
                            {otherErrors.map((message) => (
                                <li key={message}>{message}</li>
                            ))}
                        </ul>
                    </Alert>
                </div>
            )}

            {design && <VariantPicker definition={definition} value={block.variant} onChange={onVariant} />}

            {design ? (
                <Tabs defaultValue="content" className="flex min-h-0 flex-col">
                    <TabsList>
                        <TabsTrigger value="content">
                            <Type />
                            Content
                            {Object.keys(fieldErrors).length > 0 && <CircleAlert className="text-destructive" />}
                        </TabsTrigger>
                        <TabsTrigger value="style">
                            <Paintbrush />
                            Style
                        </TabsTrigger>
                        <TabsTrigger value="advanced">
                            <SlidersHorizontal />
                            Advanced
                        </TabsTrigger>
                    </TabsList>
                    <TabsContent value="content">{content}</TabsContent>
                    <TabsContent value="style">
                        <StyleTab
                            groups={definition.styles}
                            style={block.style}
                            defaults={defaults}
                            device={device}
                            onDevice={onDevice}
                            state={state}
                            onState={setState}
                            scope={block.id}
                            onChange={onStyle}
                        />
                    </TabsContent>
                    <TabsContent value="advanced" className="grid gap-3 p-4">
                        <AnchorField block={block} serverError={anchorError} onChange={onAnchor} />
                        {definition.accepts?.effects && (
                            <div className="grid gap-2">
                                <div>
                                    <h3 className="text-[13px] font-semibold">Effects</h3>
                                    <p className="text-[13px] text-muted-foreground">
                                        Animations from the theme. Published pages skip them for people who ask for less
                                        motion.
                                    </p>
                                </div>
                                <EffectsPicker value={block.effects} onChange={onEffects} />
                            </div>
                        )}
                        <div className="mt-2 border-t pt-4">
                            <h3 className="text-[13px] font-semibold">Custom CSS properties</h3>
                            <p className="text-[13px] text-muted-foreground">
                                Any allowed CSS property, per screen size or state. Use this for what the Style tab
                                doesn't cover.
                            </p>
                        </div>
                        <StylePanel style={block.style} scope={block.id} onChange={onStyle} />
                        {definition.accepts?.theme && (
                            <div className="mt-2 grid gap-3 border-t pt-4">
                                <div>
                                    <h3 className="text-[13px] font-semibold">Theme overrides</h3>
                                    <p className="text-[13px] text-muted-foreground">
                                        Change tokens for everything inside this block. Everything else follows the page
                                        and site themes.
                                    </p>
                                </div>
                                <ThemeOverridesEditor
                                    value={block.theme}
                                    onChange={onTheme}
                                    problems={errors
                                        .filter((error) => error.field.startsWith('theme'))
                                        .map((error) => ({
                                            path: error.field.split('.').slice(1).join('.'),
                                            message: error.message,
                                        }))}
                                />
                            </div>
                        )}
                    </TabsContent>
                </Tabs>
            ) : (
                content
            )}
        </div>
    );
}

/** Gives the block an HTML `id`, so links can jump straight to it. */
function AnchorField({
    block,
    serverError,
    onChange,
}: {
    block: BlockNode;
    serverError?: string;
    onChange: (anchor: string | undefined, key: string) => void;
}) {
    const { anchors } = useLinkTargets();
    const anchor = block.anchor ?? '';
    const taken = anchors.some((other) => other.anchor === anchor && other.blockId !== block.id);
    const error =
        anchor === ''
            ? undefined
            : !anchorPattern.test(anchor) || anchor.length > 64
              ? 'Use lowercase letters, numbers and dashes, starting with a letter.'
              : taken
                ? 'Another block on this page already uses this anchor.'
                : serverError;

    return (
        <Field
            label="Anchor"
            error={error}
            hint={anchor ? `Links to #${anchor} jump to this block.` : 'Name this block so links can jump to it.'}
        >
            {(control) => (
                <div className="relative">
                    <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 font-mono text-[13px] text-muted-foreground">
                        #
                    </span>
                    <Input
                        {...control}
                        value={anchor}
                        maxLength={64}
                        placeholder="pricing"
                        spellCheck={false}
                        onChange={(event) => {
                            const next = event.target.value.toLowerCase().replace(/[\s_]+/g, '-');
                            onChange(next === '' ? undefined : next, `${block.id}.anchor`);
                        }}
                        className="pl-6 font-mono text-[13px]"
                    />
                </div>
            )}
        </Field>
    );
}

function VariantPicker({
    definition,
    value,
    onChange,
}: {
    definition: BlockDefinition;
    value: string | undefined;
    onChange: (variant: string | undefined) => void;
}) {
    const variants = Object.entries(definition.variants ?? {});
    if (variants.length < 2) {
        return null;
    }

    const [defaultName] = variants[0] ?? [];
    const current = value ?? defaultName;

    return (
        <div className="grid gap-1.5 border-b px-4 py-3">
            <label htmlFor="block-variant" className="text-[13px] font-medium">
                Variant
            </label>
            <Select
                id="block-variant"
                value={current}
                onChange={(event) => onChange(event.target.value === defaultName ? undefined : event.target.value)}
            >
                {variants.map(([name, variant]) => (
                    <option key={name} value={name}>
                        {variant.label}
                    </option>
                ))}
            </Select>
            {definition.variants?.[current ?? '']?.description && (
                <p className="text-[13px] text-muted-foreground">{definition.variants[current ?? '']?.description}</p>
            )}
        </div>
    );
}
