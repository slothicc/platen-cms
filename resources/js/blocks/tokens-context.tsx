import { createContext, useContext, useMemo } from 'react';

import { defaultTokens, resolvedTokens, type Tokens } from './tokens.ts';

const TokensContext = createContext<Tokens>(defaultTokens);

/** Whoever shows or edits blocks provides the site's theme, so previews and pickers match the published site. */
export const TokensProvider = TokensContext.Provider;

export const useTokens = () => useContext(TokensContext);

const FontFilesContext = createContext<Record<number, string | undefined>>({});

/** The URL of each font file the theme uses, by media id. */
export const FontFilesProvider = FontFilesContext.Provider;

export const useFontFiles = () => useContext(FontFilesContext);

/** The theme's tokens by group, with the value each compiles to. */
export function useTokenValues() {
    const tokens = useTokens();

    return useMemo(() => resolvedTokens(tokens), [tokens]);
}
