import { cn, initials } from '@/lib/utils';

const palettes = [
    'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300',
    'bg-sky-500/15 text-sky-700 dark:text-sky-300',
    'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
    'bg-amber-500/20 text-amber-800 dark:text-amber-300',
    'bg-rose-500/15 text-rose-700 dark:text-rose-300',
    'bg-violet-500/15 text-violet-700 dark:text-violet-300',
];

function palette(seed: string) {
    let hash = 0;

    for (let index = 0; index < seed.length; index++) {
        hash += seed.charCodeAt(index);
    }

    return palettes[hash % palettes.length];
}

export function Avatar({ name, className }: { name: string; className?: string }) {
    return (
        <span
            aria-hidden
            className={cn(
                'inline-flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
                palette(name),
                className,
            )}
        >
            {initials(name)}
        </span>
    );
}
