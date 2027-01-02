import type { AgentSourceKind } from '@relay/shared';
import { create } from 'zustand';

interface ShownRun {
  readonly source: AgentSourceKind | null;
  readonly key: string;
  readonly order: readonly string[];
}

interface ShownRunState {
  readonly shown: ShownRun | null;
}

export const useShownRunStore = create<ShownRunState>(() => ({ shown: null }));

export const shownIn =
  (source: AgentSourceKind | null) =>
  ({ shown }: ShownRunState): ShownRun | null =>
    shown !== null && shown.source === source ? shown : null;
