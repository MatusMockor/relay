import {
  type AgentRun,
  type AgentSourceKind,
  type AgentWorkRef,
  agentWorkKeyOf,
  sameAgentWork,
} from '@relay/shared';
import { useMemo } from 'react';
import { useAgentOverviewQuery, useVisibleAgentClient } from '../../agents/use-agent-overview';
import { runListOf } from '../../agents/run-groups';
import { useVisibleAgentSources } from '../../agents/use-visible-overview';

const NO_RUNS: readonly AgentRun[] = [];

const useOpenableRuns = (sources: readonly AgentSourceKind[] | null): readonly AgentRun[] => {
  const { data } = useAgentOverviewQuery(useVisibleAgentClient());
  const runs = data === undefined || sources === null ? NO_RUNS : runListOf(data, sources).runs;
  return useMemo(() => runs.filter(({ work }) => work !== null), [runs]);
};

const useSourceRuns = (source: AgentWorkRef['source']): readonly AgentRun[] =>
  useOpenableRuns([source]);

export const useWorkRun = (ref: AgentWorkRef): AgentRun | null => {
  const runs = useSourceRuns(ref.source);
  const key = agentWorkKeyOf(ref);
  return runs.find(({ work }) => work !== null && agentWorkKeyOf(work) === key) ?? null;
};

export interface OtherRuns {
  readonly waiting: boolean;
  readonly runs: readonly AgentRun[];
}

const othersOf = (ref: AgentWorkRef, runs: readonly AgentRun[]): readonly AgentRun[] =>
  runs.filter(({ work }) => work !== null && !sameAgentWork(work, ref));

export const useOtherRuns = (ref: AgentWorkRef): OtherRuns => {
  const ofSource = othersOf(ref, useSourceRuns(ref.source));
  const waiting = othersOf(ref, useOpenableRuns(useVisibleAgentSources())).filter(
    ({ state }) => state === 'needsMe',
  );
  return ref.source === 'paperclip' && waiting.length > 0
    ? { waiting: true, runs: waiting }
    : { waiting: false, runs: ofSource };
};
