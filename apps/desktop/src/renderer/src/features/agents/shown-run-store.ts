import type { AgentSourceKind } from '@relay/shared';
import { create } from 'zustand';

interface ShownRun {
  readonly source: AgentSourceKind | null;
  readonly key: string;
}

interface ShownRunState {
  readonly shown: ShownRun | null;
}

export const useShownRunStore = create<ShownRunState>(() => ({ shown: null }));

export const shownKeyIn =
  (source: AgentSourceKind | null) =>
  ({ shown }: ShownRunState): string | null =>
    shown !== null && shown.source === source ? shown.key : null;
