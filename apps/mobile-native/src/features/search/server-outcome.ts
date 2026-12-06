import { OFFLINE_NOTE, PARTIAL_NOTE, resultCount, type SearchResult } from '@relay/client';
import type { ServerSearchState } from '@relay/client/react';

const HIDDEN: ReadonlySet<ServerSearchState['status']> = new Set([
  'idle',
  'skipped',
  'unsupported',
]);

const NOTES: Partial<Record<ServerSearchState['status'], string>> = {
  partial: PARTIAL_NOTE,
  offline: OFFLINE_NOTE,
};

const ANSWERED: ReadonlySet<ServerSearchState['status']> = new Set(['ok', 'partial', 'offline']);

export const serverNoteOf = (state: ServerSearchState): string | undefined => NOTES[state.status];

export const isServerSectionShown = (
  state: ServerSearchState,
  results: readonly SearchResult[],
): boolean => {
  if (HIDDEN.has(state.status)) {
    return false;
  }
  if (state.status !== 'ok') {
    return true;
  }
  return results.length > 0;
};

export const serverOutcomeOf = (
  state: ServerSearchState,
  results: readonly SearchResult[],
): string | null => {
  if (!ANSWERED.has(state.status)) {
    return null;
  }
  if (state.status === 'ok' && results.length === 0) {
    return 'Na serveri sme nič nenašli.';
  }
  return `Na serveri: ${resultCount(results.length)}`;
};
