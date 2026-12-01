import type { ThreadId } from '@relay/shared';
import { create } from 'zustand';

export type CompletionPhase = 'completing' | 'undoing';
export type CompletionPhases = ReadonlyMap<ThreadId, CompletionPhase>;

const NO_PHASES: CompletionPhases = new Map();

export const useCompletions = create<{ readonly phases: CompletionPhases }>(() => ({
  phases: NO_PHASES,
}));

export const setCompletionPhase = (threadId: ThreadId, phase: CompletionPhase | null): void => {
  useCompletions.setState(({ phases }) => {
    const next = new Map(phases);
    next.delete(threadId);
    return { phases: phase === null ? next : next.set(threadId, phase) };
  });
};

export const isCompletionBusy = (threadId: ThreadId): boolean =>
  useCompletions.getState().phases.has(threadId);

export const resetCompletions = (): void => {
  useCompletions.setState({ phases: NO_PHASES });
};
