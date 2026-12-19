import { createContext, useContext, useMemo } from 'react';

import type { BlockNode } from './document.ts';
import { expandPatterns, type Pattern } from './patterns.ts';

const PatternsContext = createContext<Pattern[]>([]);

/** Whoever shows or edits pages provides the site's patterns, so their `pattern` blocks can be drawn. */
export const PatternsProvider = PatternsContext.Provider;

export const usePatterns = () => useContext(PatternsContext);

/** The blocks with each pattern instance replaced by what it stands for, and which instance owns what. */
export function useExpandedBlocks(blocks: unknown) {
    const patterns = usePatterns();

    return useMemo(
        () =>
            Array.isArray(blocks)
                ? expandPatterns(blocks as BlockNode[], patterns)
                : { blocks, owners: {} as Record<string, string> },
        [blocks, patterns],
    );
}
