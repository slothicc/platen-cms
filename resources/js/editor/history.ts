import type { PageContent } from './tree.ts';

export type EditorState = {
    content: PageContent;
    selectedId: string | null;
    past: PageContent[];
    future: PageContent[];
    /** Changes with the same key in quick succession, like typing into one field, undo together. */
    lastChange: { key: string; at: number } | null;
};

export type EditorAction =
    | { type: 'select'; id: string | null }
    | { type: 'change'; change: (content: PageContent) => PageContent; key?: string; select?: string | null }
    | { type: 'undo' }
    | { type: 'redo' };

const HISTORY_LIMIT = 100;
const COALESCE_MS = 1000;

export function initialState(content: PageContent): EditorState {
    return { content, selectedId: null, past: [], future: [], lastChange: null };
}

export function editorReducer(state: EditorState, action: EditorAction): EditorState {
    switch (action.type) {
        case 'select':
            return { ...state, selectedId: action.id };

        case 'change': {
            const content = action.change(state.content);
            if (content === state.content) {
                return state;
            }

            const now = Date.now();
            const coalesce =
                action.key !== undefined &&
                state.lastChange?.key === action.key &&
                now - state.lastChange.at < COALESCE_MS;

            return {
                content,
                selectedId: action.select !== undefined ? action.select : state.selectedId,
                past: coalesce ? state.past : [...state.past, state.content].slice(-HISTORY_LIMIT),
                future: [],
                lastChange: action.key !== undefined ? { key: action.key, at: now } : null,
            };
        }

        case 'undo': {
            const previous = state.past.at(-1);
            if (!previous) {
                return state;
            }

            return {
                ...state,
                content: previous,
                past: state.past.slice(0, -1),
                future: [state.content, ...state.future],
                lastChange: null,
            };
        }

        case 'redo': {
            const [next, ...future] = state.future;
            if (!next) {
                return state;
            }

            return { ...state, content: next, past: [...state.past, state.content], future, lastChange: null };
        }
    }
}
