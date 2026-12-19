import { effectTriggers } from '@/blocks/effects';
import { useTokens } from '@/blocks/tokens-context';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';

/** Which of the theme's effect presets a block uses. A preset the theme no longer has stays listed, so it can be removed. */
export function EffectsPicker({
    value,
    onChange,
}: {
    value: string[] | undefined;
    onChange: (effects: string[] | undefined) => void;
}) {
    const presets = useTokens().effects ?? {};
    const chosen = value ?? [];
    const missing = chosen.filter((name) => !(name in presets));

    const set = (name: string, on: boolean) => {
        const next = on ? [...chosen, name] : chosen.filter((other) => other !== name);
        onChange(next.length > 0 ? next : undefined);
    };

    if (Object.keys(presets).length === 0 && missing.length === 0) {
        return <p className="text-[13px] text-muted-foreground">The theme has no effects yet.</p>;
    }

    return (
        <ul className="grid gap-1.5">
            {Object.entries(presets).map(([name, preset]) => (
                <Row
                    key={name}
                    name={name}
                    label={effectTriggers[preset.trigger]?.label}
                    checked={chosen.includes(name)}
                    onChange={(on) => set(name, on)}
                />
            ))}
            {missing.map((name) => (
                <Row key={name} name={name} label="No longer in the theme" checked onChange={(on) => set(name, on)} />
            ))}
        </ul>
    );
}

function Row({
    name,
    label,
    checked,
    onChange,
}: {
    name: string;
    label: string | undefined;
    checked: boolean;
    onChange: (on: boolean) => void;
}) {
    return (
        <li className="flex items-center justify-between gap-3 rounded-md border bg-muted/30 px-2.5 py-1.5">
            <label htmlFor={`effect-${name}`} className="min-w-0 cursor-pointer">
                <span className="block truncate font-mono text-[13px] font-medium">{name}</span>
                <span className="block text-xs text-muted-foreground">{label}</span>
            </label>
            <div className="flex items-center gap-2">
                {label === 'No longer in the theme' && <Badge tone="warning">Missing</Badge>}
                <Switch id={`effect-${name}`} checked={checked} onCheckedChange={onChange} />
            </div>
        </li>
    );
}
