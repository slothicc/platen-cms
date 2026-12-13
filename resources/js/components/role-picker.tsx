import { roleOrder, roles } from '@/lib/roles';
import { cn } from '@/lib/utils';
import type { Role } from '@/types';

type RolePickerProps = {
    name: string;
    defaultValue: Role;
    disabled?: boolean;
    error?: string;
    hint?: string;
};

export function RolePicker({ name, defaultValue, disabled = false, error, hint }: RolePickerProps) {
    return (
        <fieldset className="grid gap-1.5" disabled={disabled}>
            <legend className="mb-1.5 text-sm font-medium text-foreground">Role</legend>
            <div className="grid gap-2 sm:grid-cols-2">
                {roleOrder.map((role) => (
                    <label
                        key={role}
                        className={cn(
                            'relative flex cursor-pointer gap-3 rounded-lg border bg-surface p-3.5 transition-colors',
                            'hover:bg-muted/50 has-checked:border-primary has-checked:bg-accent/60 has-checked:ring-1 has-checked:ring-primary',
                            'has-focus-visible:ring-2 has-focus-visible:ring-ring',
                            disabled && 'cursor-not-allowed opacity-60 hover:bg-surface',
                        )}
                    >
                        <input
                            type="radio"
                            name={name}
                            value={role}
                            defaultChecked={role === defaultValue}
                            className="mt-0.5 size-4 shrink-0 accent-primary"
                        />
                        <span className="grid gap-0.5">
                            <span className="text-sm font-medium">{roles[role].label}</span>
                            <span className="text-[13px] leading-snug text-muted-foreground">
                                {roles[role].description}
                            </span>
                        </span>
                    </label>
                ))}
            </div>
            {error ? (
                <p className="text-[13px] text-destructive">{error}</p>
            ) : (
                hint && <p className="text-[13px] text-muted-foreground">{hint}</p>
            )}
        </fieldset>
    );
}
