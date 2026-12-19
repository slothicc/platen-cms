import { Link } from '@inertiajs/react';
import { Blocks, Pencil, Unlink } from 'lucide-react';
import { useMemo } from 'react';

import type { Pattern } from '@/blocks/patterns';
import { withDefaults } from '@/blocks/patterns';
import type { BlockNode } from '@/blocks/document';
import { recordFields } from '@/collections/record-fields';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';

import { PropsForm } from './props-form';

type PatternInstanceProps = {
    block: BlockNode;
    pattern: Pattern | undefined;
    design: boolean;
    errors: { field: string; message: string }[];
    onValues: (values: Record<string, unknown>, key: string) => void;
    onDetach: () => void;
};

/**
 * A pattern on the page: what its parameters say here. Which pattern it is belongs to the layout, so
 * designers can detach it into plain blocks, and anyone who can edit the page fills in the values.
 */
export function PatternInstance({ block, pattern, design, errors, onValues, onDetach }: PatternInstanceProps) {
    const values = ((block.props as { values?: Record<string, unknown> } | undefined)?.values ?? {}) as Record<
        string,
        unknown
    >;
    const fields = useMemo(() => recordFields(pattern?.content.parameters ?? []), [pattern]);
    const fieldErrors: Record<string, string> = {};
    const otherErrors: string[] = [];
    for (const { field, message } of errors) {
        const match = field.match(/^props\.values\.(.+)$/);
        if (match?.[1]) {
            fieldErrors[match[1]] = message;
        } else {
            otherErrors.push(message);
        }
    }

    return (
        <div className="flex min-h-0 flex-col">
            <div className="flex items-start gap-3 border-b px-4 py-3">
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                    <Blocks className="size-4" />
                </span>
                <div className="min-w-0">
                    <h2 className="text-sm font-semibold">{pattern?.title ?? 'Pattern'}</h2>
                    <p className="line-clamp-2 text-[13px] text-muted-foreground">
                        {pattern?.content.description ?? 'A saved arrangement of blocks.'}
                    </p>
                </div>
            </div>

            {(otherErrors.length > 0 || !pattern) && (
                <div className="px-4 pt-4">
                    <Alert tone="error">
                        {pattern
                            ? otherErrors.join(' ')
                            : "This pattern isn't available any more. Remove this block to save."}
                    </Alert>
                </div>
            )}

            {pattern && (
                <div className="grid gap-4 p-4">
                    {fields.length > 0 ? (
                        <PropsForm
                            fields={fields}
                            values={values}
                            errors={fieldErrors}
                            scope={`${block.id}.values`}
                            onChange={(next, key) => onValues(next, key)}
                        />
                    ) : (
                        <p className="text-[13px] text-muted-foreground">This pattern has no parameters to fill in.</p>
                    )}
                    {fields.some((field) => withDefaults(pattern, undefined)[field.name] !== undefined) && (
                        <p className="text-[13px] text-muted-foreground">
                            Anything left empty shows the pattern's default.
                        </p>
                    )}
                </div>
            )}

            {design && pattern && (
                <div className="grid gap-2 border-t p-4">
                    <Button asChild variant="outline" size="sm" className="justify-self-start">
                        <Link href={`/admin/patterns/${pattern.id}/edit`}>
                            <Pencil />
                            Edit pattern
                        </Link>
                    </Button>
                    <p className="text-[13px] text-muted-foreground">
                        Changes to the pattern show on every page that uses it.
                    </p>
                    <ConfirmDialog
                        trigger={
                            <Button variant="outline" size="sm" className="justify-self-start">
                                <Unlink />
                                Detach from pattern
                            </Button>
                        }
                        title="Detach from the pattern?"
                        description="The blocks stay here as they are now, and you can change them freely. They stop following the pattern, so later changes to it won't reach them."
                        confirmLabel="Detach"
                        onConfirm={onDetach}
                    />
                </div>
            )}
        </div>
    );
}
