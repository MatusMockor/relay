import type { AgentOverview, AgentRun, AgentSourceKind } from '@relay/shared';
import { useEffect } from 'react';
import { useUiStore } from '../../state/ui-store';
import { type AgentsScreen, agentsScreen } from './agents-screen';
import { runKeyOf } from './run-key';
import { shownKeyIn, useShownRunStore } from './shown-run-store';

const NOT_READ: AgentOverview = [];

export const useAgentsScreen = (
  data: AgentOverview | undefined,
  sources: readonly AgentSourceKind[],
  source: AgentSourceKind | null,
): AgentsScreen => {
  const selectedKey = useUiStore((state) => state.agentRunKey);
  const shownKey = useShownRunStore(shownKeyIn(source));
  const listed = sources.filter((kind) => source === null || kind === source);
  return agentsScreen(data ?? NOT_READ, listed, { selectedKey, shownKey });
};

export const useKeepShownRun = (
  selected: AgentRun | null,
  source: AgentSourceKind | null,
  settled: boolean,
): void => {
  const key = selected === null || !settled ? null : runKeyOf(selected);
  useEffect(() => {
    if (key !== null) {
      useShownRunStore.setState({ shown: { source, key } });
    }
  }, [key, source]);
  useEffect(
    () => () => {
      useShownRunStore.setState({ shown: null });
    },
    [],
  );
};
