import { type AgentRun, type AgentWorkRef, agentWorkKeyOf, sameAgentWork } from '@relay/shared';
import { useMemo } from 'react';
import { useAgentOverviewQuery, useVisibleAgentClient } from '../../agents/use-agent-overview';
import { runListOf } from '../../agents/run-groups';

const NO_RUNS: readonly AgentRun[] = [];

export const useWorkRuns = (source: AgentWorkRef['source']): readonly AgentRun[] => {
  const { data } = useAgentOverviewQuery(useVisibleAgentClient());
  return useMemo(
    () =>
      data === undefined
        ? NO_RUNS
        : runListOf(data, [source]).runs.filter(({ work }) => work !== null),
    [data, source],
  );
};

export const useWorkRun = (ref: AgentWorkRef): AgentRun | null => {
  const runs = useWorkRuns(ref.source);
  const key = agentWorkKeyOf(ref);
  return runs.find(({ work }) => work !== null && agentWorkKeyOf(work) === key) ?? null;
};

export interface OtherRuns {
  readonly waiting: boolean;
  readonly runs: readonly AgentRun[];
}

export const otherRunsOf = (ref: AgentWorkRef, runs: readonly AgentRun[]): OtherRuns => {
  const others = runs.filter(({ work }) => work !== null && !sameAgentWork(work, ref));
  const waiting = others.filter(({ state }) => state === 'needsMe');
  return ref.source === 'paperclip' && waiting.length > 0
    ? { waiting: true, runs: waiting }
    : { waiting: false, runs: others };
};
