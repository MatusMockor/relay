import type { AgentOverview, AgentRun, AgentSourceKind } from '@relay/shared';
import { selectedNextKey } from '../next/next-selection';
import { POSTPONED } from './postponed/postpone-words';
import type { RunKeys } from './postponed/use-postponed';
import { type AgentRunGroup, type AgentRunList, runListOf } from './run-groups';
import { runKeyOf } from './run-key';

export interface AgentsScreen extends AgentRunList {
  readonly selected: AgentRun | null;
  readonly postponed: readonly AgentRun[];
}

export interface RunChoice {
  readonly selectedKey: string | null;
  readonly shownKey: string | null;
  readonly order: readonly string[];
}

export interface PostponedView {
  readonly keys: RunKeys;
  readonly listed: boolean;
}

const selectedIn = (
  runs: readonly AgentRun[],
  { selectedKey, shownKey, order }: RunChoice,
): AgentRun | null => {
  const keys = runs.map(runKeyOf);
  const chosen = [selectedKey, shownKey].find((key) => key !== null && keys.includes(key));
  const key = selectedNextKey(chosen ?? shownKey, order, keys);
  return runs.find((run) => runKeyOf(run) === key) ?? null;
};

const AFTER_POSTPONED: ReadonlySet<AgentRunGroup['state']> = new Set(['working', 'done']);

const withPostponedGroup = (
  groups: readonly AgentRunGroup[],
  postponed: readonly AgentRun[],
  { keys, listed }: PostponedView,
): readonly AgentRunGroup[] => {
  if (postponed.length === 0) {
    return groups;
  }
  const kept = groups
    .map((group) => ({ ...group, runs: group.runs.filter((run) => !keys.has(runKeyOf(run))) }))
    .filter(({ runs }) => runs.length > 0);
  return [
    ...kept.filter(({ state }) => !AFTER_POSTPONED.has(state)),
    { state: 'postponed', label: POSTPONED, runs: listed ? postponed : [] },
    ...kept.filter(({ state }) => AFTER_POSTPONED.has(state)),
  ];
};

export const agentsScreen = (
  data: AgentOverview,
  sources: readonly AgentSourceKind[],
  view: PostponedView,
  choice: RunChoice,
): AgentsScreen => {
  const list = runListOf(data, sources);
  const postponed = list.runs.filter((run) => view.keys.has(runKeyOf(run)));
  const groups = withPostponedGroup(list.groups, postponed, view);
  const runs = groups.flatMap((group) => group.runs);
  return {
    overview: list.overview,
    groups,
    runs,
    postponed,
    selected: selectedIn(runs, choice),
  };
};
