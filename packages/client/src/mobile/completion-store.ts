import type { ThreadId } from '@relay/shared';
import { createStore, useStore } from 'zustand';

export type CompletionPhase = 'completing' | 'undoing';
export type CompletionPhases = ReadonlyMap<ThreadId, CompletionPhase>;

export interface CompletionStore {
  readonly usePhases: <T>(select: (phases: CompletionPhases) => T) => T;
  readonly setPhase: (threadId: ThreadId, phase: CompletionPhase | null) => void;
  readonly isBusy: (threadId: ThreadId) => boolean;
  readonly reset: () => void;
}

const NO_PHASES: CompletionPhases = new Map();

export const createCompletionStore = (): CompletionStore => {
  const store = createStore<{ readonly phases: CompletionPhases }>(() => ({ phases: NO_PHASES }));

  return {
    usePhases: (select) => useStore(store, (state) => select(state.phases)),
    setPhase: (threadId, phase) => {
      store.setState(({ phases }) => {
        const next = new Map(phases);
        next.delete(threadId);
        return { phases: phase === null ? next : next.set(threadId, phase) };
      });
    },
    isBusy: (threadId) => store.getState().phases.has(threadId),
    reset: () => {
      store.setState({ phases: NO_PHASES });
    },
  };
};
