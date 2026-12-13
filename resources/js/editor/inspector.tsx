import { CircleAlert, Paintbrush, SlidersHorizontal, Type } from 'lucide-react';
import { useState } from 'react';

import type { BlockDefinition, StyleObject } from '@/blocks/define';
import type { BlockNode } from '@/blocks/document';
import { findBlock as findDefinition } from '@/blocks/registry';
import { mergeStyles } from '@/blocks/style';
import { Alert } from '@/components/ui/alert';
import { Select } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

import { blockIcon } from './block-meta';
import { blockFields, fieldProblems, humanize } from './fields';
import { PropsForm } from './props-form';
import type { Device } from './responsive';
import { StylePanel } from './style-panel';
import { StyleTab } from './style-tab';

type InspectorProps = {
    block: BlockNode;
    design: boolean;
    errors: { field: string; message: string }[];
    onProps: (props: Record<string, unknown>, key: string) => void;
    onVariant: (variant: string | undefined) => void;
    onStyle: (style: StyleObject | undefined, key: string) => void;
    device: Device;
    onDevice: (device: Device) => void;
};

export function Inspector({ block, design, errors, onProps, onVariant, onStyle, device, onDevice }: InspectorProps) {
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
    const fieldErrors = { ...fieldProblems(definition.props, props) };
    const otherErrors: string[] = [];
    for (const { field, message } of errors) {
        if (field.startsWith('props.')) {
            fieldErrors[field.slice('props.'.length)] = message;
        } else {
            otherErrors.push(field ? `${humanize(field.split('.')[0] ?? field)}: ${message}` : message);
        }
    }

    const fields = blockFields(definition);
    const parsed = definition.props.safeParse(props);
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
                        <div>
                            <h3 className="text-[13px] font-semibold">Custom CSS properties</h3>
                            <p className="text-[13px] text-muted-foreground">
                                Any allowed CSS property, per screen size or state. Use this for what the Style tab
                                doesn't cover.
                            </p>
                        </div>
                        <StylePanel style={block.style} scope={block.id} onChange={onStyle} />
                    </TabsContent>
                </Tabs>
            ) : (
                content
            )}
        </div>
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
