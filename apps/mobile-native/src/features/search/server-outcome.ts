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

type AnsweredState = Extract<ServerSearchState, { readonly threads: readonly unknown[] }>;

const isAnswered = (state: ServerSearchState): state is AnsweredState =>
  state.status === 'ok' || state.status === 'partial' || state.status === 'offline';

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

const sentenceOf = (state: AnsweredState, results: readonly SearchResult[]): string => {
  if (results.length > 0) {
    return `Na serveri: ${resultCount(results.length)}`;
  }
  if (state.threads.length > 0) {
    return 'Na serveri nie je nič nové.';
  }
  return 'Na serveri sme nič nenašli.';
};

export const serverOutcomeOf = (
  state: ServerSearchState,
  results: readonly SearchResult[],
): string | null => {
  if (!isAnswered(state)) {
    return null;
  }
  if (state.status === 'offline') {
    return OFFLINE_NOTE;
  }
  const note = serverNoteOf(state);
  const sentence = sentenceOf(state, results);
  return note === undefined ? sentence : `${sentence} ${note}`;
};
