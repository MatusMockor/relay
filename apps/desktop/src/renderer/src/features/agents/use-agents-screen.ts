import type { AgentOverview, AgentSourceKind } from '@relay/shared';
import { useLayoutEffect, useMemo } from 'react';
import { useUiStore } from '../../state/ui-store';
import { type AgentsScreen, agentsScreen } from './agents-screen';
import { usePostponedStore } from './postponed/postponed-store';
import { usePostponedKeys } from './postponed/use-postponed';
import { runKeyOf } from './run-key';
import { shownIn, useShownRunStore } from './shown-run-store';

const NOT_READ: AgentOverview = [];
const NO_ORDER: readonly string[] = [];

export const useAgentsScreen = (
  data: AgentOverview = NOT_READ,
  sources: readonly AgentSourceKind[],
  source: AgentSourceKind | null,
): AgentsScreen => {
  const selectedKey = useUiStore((state) => state.agentRunKey);
  const shown = useShownRunStore(shownIn(source));
  const keys = usePostponedKeys(data);
  const listed = usePostponedStore((state) => state.listed);
  const wanted = sources.filter((kind) => source === null || kind === source);
  return agentsScreen(
    data,
    wanted,
    { keys, listed },
    { selectedKey, shownKey: shown?.key ?? null, order: shown?.order ?? NO_ORDER },
  );
};

export const useKeepShownRun = (
  { selected, runs }: Pick<AgentsScreen, 'selected' | 'runs'>,
  source: AgentSourceKind | null,
  settled: boolean,
): void => {
  const chosenKey = useUiStore((state) => state.agentRunKey);
  const selectedKey = selected === null ? null : runKeyOf(selected);
  const key = settled || selectedKey === chosenKey ? selectedKey : null;
  const listed = runs.map(runKeyOf).join('\n');
  const order = useMemo(() => listed.split('\n'), [listed]);
  useLayoutEffect(() => {
    if (key !== null) {
      useShownRunStore.setState({ shown: { source, key, order } });
    }
  }, [key, order, source]);
  useLayoutEffect(
    () => () => {
      useShownRunStore.setState({ shown: null });
    },
    [],
  );
};
