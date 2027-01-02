import { type AgentRun, type AgentWorkRef, agentWorkKeyOf, sameAgentWork } from '@relay/shared';
import { useAgentOverviewQuery, useVisibleAgentClient } from '../../agents/use-agent-overview';
import { runListOf } from '../../agents/run-groups';
import { useWaitingRuns } from '../../agents/use-waiting-runs';

const NO_RUNS: readonly AgentRun[] = [];

const useSourceRuns = (source: AgentWorkRef['source']): readonly AgentRun[] => {
  const { data } = useAgentOverviewQuery(useVisibleAgentClient());
  return data === undefined ? NO_RUNS : runListOf(data, [source]).runs;
};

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
  const waiting = othersOf(ref, useWaitingRuns());
  return ref.source === 'paperclip' && waiting.length > 0
    ? { waiting: true, runs: waiting }
    : { waiting: false, runs: ofSource };
};
