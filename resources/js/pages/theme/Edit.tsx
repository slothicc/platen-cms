import { Head, router, useForm } from '@inertiajs/react';
import { RefreshCw } from 'lucide-react';
import { type ReactNode, type RefObject, useEffect, useMemo, useRef, useState } from 'react';

import type { Tokens } from '@/blocks/tokens';
import { FontFilesProvider, TokensProvider } from '@/blocks/tokens-context';
import { BlockPreview, type PreviewWidth, PreviewWidthPicker } from '@/components/block-preview';
import { PageHeader } from '@/components/page-header';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { type SaveStatus, useAutosave } from '@/editor/use-autosave';
import AdminLayout from '@/layouts/admin-layout';
import { formatDateTime } from '@/lib/utils';
import { useMediaItems } from '@/media/library';
import { HandoverDialog } from '@/locking/handover-dialog';
import type { LockState } from '@/locking/heartbeat';
import { LockBanner } from '@/locking/lock-banner';
import { useHeldLock, useWatchedLock } from '@/locking/use-edit-lock';
import { samplePage } from '@/theme/sample-page';
import { TokenEditor } from '@/theme/token-editor';
import type { ErrorAt } from '@/theme/token-fields';
import type { HistoryEntry } from '@/types';

type Props = {
    theme: { id: string };
    draft: { id: number; number: number; content: Tokens; createdAt: string };
    workingCopy: { content: Tokens; updatedAt: string; editor: string | null; mine: boolean } | null;
    /** Whether this editor has the theme, or who does. */
    lock: LockState;
    history: HistoryEntry[];
};

export default function EditTheme(props: Props) {
    return props.lock.mine ? <HeldTheme {...props} /> : <WatchedTheme {...props} />;
}

/** The editor, for whoever holds the theme's lock. It lives above the form so saving a version keeps it. */
function HeldTheme(props: Props) {
    const lock = useHeldLock(props.theme.id, 'theme');
    const flush = useRef<() => Promise<void>>(async () => {});

    return (
        <>
            {/* A saved version moves the draft on: start the form again from it... */}
            <ThemeForm key={props.draft.id} {...props} flushRef={flush} />
            <HandoverDialog
                request={lock.answering}
                noun="theme"
                onChoose={(resolution) => lock.handOver(resolution, () => flush.current())}
                onClose={lock.dismiss}
            />
        </>
    );
}

/** The theme as its editor left it, read-only while someone else has it open. */
function WatchedTheme(props: Props) {
    const watched = useWatchedLock(props.theme.id, props.lock);

    return (
        <ThemeForm
            {...props}
            banner={
                <LockBanner
                    className="mb-6"
                    holder={watched.holder}
                    noun="theme"
                    waiting={watched.waiting}
                    asking={watched.asking}
                    onAsk={() => void watched.ask()}
                    onStart={watched.startEditing}
                />
            }
        />
    );
}

function ThemeForm({
    draft,
    workingCopy,
    history,
    flushRef,
    banner,
}: Props & { flushRef?: RefObject<() => Promise<void>>; banner?: ReactNode }) {
    const readOnly = flushRef === undefined;
    const form = useForm({ content: (workingCopy?.content ?? draft.content) as Tokens });
    const tokens = form.data.content;
    const autosave = useAutosave('/admin/theme/working-copy', draft.id, tokens, true, 'content');
    const changed = JSON.stringify(tokens) !== JSON.stringify(draft.content);

    const errors = form.errors as Record<string, string>;
    const problems = Object.entries(errors).filter(([key]) => key === 'content' || key.startsWith('content.'));
    const error: ErrorAt = (...path) => errors[`content.${path.join('.')}`];

    useEffect(() => {
        if (flushRef) {
            flushRef.current = autosave.flush;
        }
    }, [flushRef, autosave.flush]);

    form.transform((data) => ({ base_revision_id: draft.id, content: data.content }));

    return (
        <form
            onSubmit={(event) => {
                event.preventDefault();
                form.put('/admin/theme', { preserveScroll: true });
            }}
        >
            <Head title="Theme" />
            <PageHeader
                title="Theme"
                description={
                    readOnly
                        ? `Version ${draft.number}, saved ${formatDateTime(draft.createdAt)}`
                        : `Version ${draft.number} · ${saveState(autosave.status, changed)}`
                }
                actions={
                    !readOnly && (
                        <Button type="submit" disabled={form.processing || !changed || autosave.status === 'conflict'}>
                            {form.processing ? 'Saving…' : 'Save'}
                        </Button>
                    )
                }
            />

            {banner}
            {!readOnly && workingCopy && !workingCopy.mine && (
                <Alert className="mb-6">
                    {workingCopy.editor ?? 'Someone'} was editing this and left unsaved changes,{' '}
                    {formatDateTime(workingCopy.updatedAt)}. You're carrying on from them.
                </Alert>
            )}
            {autosave.status === 'conflict' && (
                <Alert tone="error" className="mb-6">
                    Someone saved a newer version while you were editing. Reload to carry on from it.
                    <Button size="sm" variant="outline" className="ml-3" onClick={() => router.reload()}>
                        <RefreshCw />
                        Reload
                    </Button>
                </Alert>
            )}
            {problems.length > 0 && (
                <Alert tone="error" className="mb-6">
                    <p className="font-medium">The theme can't be saved yet.</p>
                    <ul className="mt-1 list-disc pl-5">
                        {problems.map(([key, message]) => (
                            <li key={key}>
                                {key !== 'content' && (
                                    <span className="font-mono text-[13px]">{key.slice('content.'.length)}: </span>
                                )}
                                {message}
                            </li>
                        ))}
                    </ul>
                </Alert>
            )}

            <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
                <div className="grid gap-6">
                    <fieldset disabled={readOnly} className="contents">
                        <TokenEditor tokens={tokens} error={error} onChange={(next) => form.setData('content', next)} />
                    </fieldset>

                    <Card>
                        <CardHeader>
                            <CardTitle>History</CardTitle>
                        </CardHeader>
                        <ol className="grid gap-3 px-6 pb-5 text-[13px]">
                            {history.slice(0, 8).map((entry) => (
                                <li key={entry.id} className="min-w-0">
                                    <p className="truncate">
                                        <span className="font-medium">Version {entry.number}</span>
                                        <span className="text-muted-foreground">
                                            {' · '}
                                            {entry.authorName ??
                                                (entry.authorType === 'agent' ? 'An agent' : 'Someone')}
                                        </span>
                                    </p>
                                    <p className="text-muted-foreground">{formatDateTime(entry.createdAt)}</p>
                                </li>
                            ))}
                        </ol>
                    </Card>
                </div>

                <ThemePreview tokens={tokens} />
            </div>
        </form>
    );
}

/** The theme on a sample page, redrawn as its tokens change. */
function ThemePreview({ tokens }: { tokens: Tokens }) {
    const [width, setWidth] = useState<PreviewWidth>('desktop');
    const [scheme, setScheme] = useState('light');
    const schemes = [
        'light',
        ...Object.keys(tokens.schemes)
            .filter((name) => name !== 'light')
            .sort(),
    ];
    const shown = schemes.includes(scheme) ? scheme : 'light';
    const darker = schemes.find((name) => name !== shown);
    const blocks = useMemo(() => samplePage(darker), [darker]);
    // Font files come from the library, so a file just chosen shows before the theme is saved...
    const { items } = useMediaItems(
        Object.values(tokens.fonts).flatMap((font) => (font.source === null ? [] : [font.source])),
    );
    const fontFiles = useMemo(() => Object.fromEntries([...items].map(([id, item]) => [id, item.url])), [items]);

    return (
        <Card className="lg:sticky lg:top-6">
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
                <CardTitle>Preview</CardTitle>
                <div className="flex flex-wrap items-center gap-2">
                    {schemes.length > 1 && (
                        <SegmentedControl
                            label="Colour scheme"
                            value={shown}
                            onValueChange={(next) => next && setScheme(next)}
                            options={schemes.map((name) => ({ value: name, label: name }))}
                        />
                    )}
                    <PreviewWidthPicker value={width} onChange={setWidth} />
                </div>
            </CardHeader>
            <CardContent className="overflow-hidden pt-0">
                <div className="overflow-hidden rounded-lg border">
                    <TokensProvider value={tokens}>
                        <FontFilesProvider value={fontFiles}>
                            <BlockPreview blocks={blocks} width={width} scheme={shown} />
                        </FontFilesProvider>
                    </TokensProvider>
                </div>
            </CardContent>
        </Card>
    );
}

function saveState(status: SaveStatus, changed: boolean) {
    switch (status) {
        case 'unsaved':
        case 'saving':
            return 'Keeping your changes…';
        case 'error':
            return "Couldn't keep your latest changes";
        case 'conflict':
            return 'A newer version exists';
        case 'saved':
            return changed ? 'Changes kept, not yet saved' : 'Up to date';
    }
}

EditTheme.layout = (page: ReactNode) => <AdminLayout>{page}</AdminLayout>;
