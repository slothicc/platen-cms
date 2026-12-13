import { type ReactNode, useId } from 'react';

import { cn } from '@/lib/utils';

type FieldProps = {
    label: ReactNode;
    error?: string;
    hint?: ReactNode;
    /** Shown on the label's right, such as a "Forgot password?" link. */
    aside?: ReactNode;
    className?: string;
    children: (control: { id: string; 'aria-invalid': boolean; 'aria-describedby'?: string }) => ReactNode;
};

/**
 * A labelled form control with its hint and validation error, wired up for screen readers.
 */
export function Field({ label, error, hint, aside, className, children }: FieldProps) {
    const id = useId();
    const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;

    return (
        <div className={cn('grid content-start gap-1.5', className)}>
            <div className="flex items-center justify-between gap-2">
                <label htmlFor={id} className="text-sm font-medium text-foreground">
                    {label}
                </label>
                {aside}
            </div>
            {children({ id, 'aria-invalid': Boolean(error), 'aria-describedby': describedBy })}
            {error ? (
                <p id={`${id}-error`} className="text-[13px] text-destructive">
                    {error}
                </p>
            ) : (
                hint && (
                    <p id={`${id}-hint`} className="text-[13px] text-muted-foreground">
                        {hint}
                    </p>
                )
            )}
        </div>
    );
}
