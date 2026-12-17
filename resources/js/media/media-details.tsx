import { router, useForm } from '@inertiajs/react';
import { Check, Copy, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Field } from '@/components/ui/field';
import { Textarea } from '@/components/ui/textarea';
import { Tooltip } from '@/components/ui/tooltip';
import { formatDateTime } from '@/lib/utils';

import { FocalPointPicker } from './focal-point-picker';
import { MediaThumbnail } from './media-thumbnail';
import { formatBytes, kindLabels, type MediaItem } from './types';

export type LibraryItem = MediaItem & { uploadedBy: string | null; canDelete: boolean };

/** Everything about one file, with its alt text, caption and focal point to edit. */
export function MediaDetails({ item, editable }: { item: LibraryItem; editable: boolean }) {
    const form = useForm({
        alt: item.alt ?? '',
        caption: item.caption ?? '',
        focal_point: item.focalPoint,
    });
    const [removing, setRemoving] = useState(false);
    const [copied, setCopied] = useState(false);

    const facts = [
        ['Type', `${kindLabels[item.kind]} · ${item.mimeType}`],
        ['Size', formatBytes(item.size)],
        ...(item.width && item.height ? [['Dimensions', `${item.width} × ${item.height}`]] : []),
        ['Uploaded', `${formatDateTime(item.createdAt)}${item.uploadedBy ? ` by ${item.uploadedBy}` : ''}`],
    ];

    return (
        <Card>
            <CardHeader className="flex flex-row items-start justify-between gap-3">
                <CardTitle className="min-w-0 break-words">{item.filename}</CardTitle>
                {item.canDelete && (
                    <ConfirmDialog
                        trigger={
                            <Button
                                variant="ghost"
                                size="icon"
                                aria-label={`Remove ${item.filename}`}
                                className="-my-1.5 -mr-2"
                            >
                                <Trash2 />
                            </Button>
                        }
                        title={`Remove ${item.filename}?`}
                        description="The file is deleted. Pages and records that use it will show an empty space instead. This can't be undone."
                        confirmLabel="Remove file"
                        destructive
                        processing={removing}
                        onConfirm={() =>
                            router.delete(`/admin/media/${item.id}`, {
                                preserveScroll: true,
                                onStart: () => setRemoving(true),
                                onFinish: () => setRemoving(false),
                            })
                        }
                    />
                )}
            </CardHeader>
            <CardContent className="grid gap-5 pt-0">
                {item.kind === 'image' ? (
                    <FocalPointPicker
                        item={item}
                        value={form.data.focal_point}
                        disabled={!editable}
                        onChange={(point) => form.setData('focal_point', point)}
                    />
                ) : item.kind === 'video' ? (
                    // biome-ignore lint/a11y/useMediaCaption: a preview of an uploaded file, which has no captions yet.
                    <video src={item.url} controls preload="metadata" className="w-full rounded-lg border bg-muted" />
                ) : (
                    <div className="aspect-[4/3] overflow-hidden rounded-lg border">
                        <MediaThumbnail item={item} />
                    </div>
                )}

                <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-[13px]">
                    {facts.map(([label, value]) => (
                        <div key={label} className="contents">
                            <dt className="text-muted-foreground">{label}</dt>
                            <dd className="min-w-0 break-words">{value}</dd>
                        </div>
                    ))}
                </dl>

                <div className="flex gap-2">
                    <Button asChild variant="outline" size="sm" className="min-w-0 flex-1">
                        <a href={item.url} target="_blank" rel="noreferrer">
                            Open file
                        </a>
                    </Button>
                    <Tooltip label={copied ? 'Copied' : 'Copy the file’s address'}>
                        <Button
                            variant="outline"
                            size="sm"
                            aria-label="Copy the file’s address"
                            onClick={() =>
                                navigator.clipboard.writeText(item.url).then(() => {
                                    setCopied(true);
                                    setTimeout(() => setCopied(false), 1500);
                                })
                            }
                        >
                            {copied ? <Check /> : <Copy />}
                        </Button>
                    </Tooltip>
                </div>

                <form
                    className="grid gap-4"
                    onSubmit={(event) => {
                        event.preventDefault();
                        form.put(`/admin/media/${item.id}`, {
                            preserveScroll: true,
                            onSuccess: () => form.setDefaults(),
                        });
                    }}
                >
                    {item.kind === 'image' && (
                        <Field
                            label="Alt text"
                            error={form.errors.alt}
                            hint="Describes the image for people who can't see it. Blocks use it unless they set their own."
                        >
                            {(control) => (
                                <Textarea
                                    {...control}
                                    rows={2}
                                    maxLength={300}
                                    disabled={!editable}
                                    value={form.data.alt}
                                    onChange={(event) => form.setData('alt', event.target.value)}
                                />
                            )}
                        </Field>
                    )}
                    <Field label="Caption" error={form.errors.caption}>
                        {(control) => (
                            <Textarea
                                {...control}
                                rows={2}
                                maxLength={1000}
                                disabled={!editable}
                                value={form.data.caption}
                                onChange={(event) => form.setData('caption', event.target.value)}
                            />
                        )}
                    </Field>
                    {(form.errors as Record<string, string>)['focal_point.x'] && (
                        <p className="text-[13px] text-destructive">The focal point must be on the image.</p>
                    )}
                    {editable && (
                        <Button
                            type="submit"
                            disabled={form.processing || !form.isDirty}
                            className="justify-self-start"
                        >
                            {form.processing ? 'Saving…' : 'Save details'}
                        </Button>
                    )}
                </form>
            </CardContent>
        </Card>
    );
}
