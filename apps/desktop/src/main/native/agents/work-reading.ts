import {
  type AgentRun,
  agentRunKeyOf,
  type AgentRunState,
  agentWorkKeyOf,
} from '@relay/shared/domain';

const PRECEDENCE: readonly AgentRunState[] = ['needsMe', 'working', 'failed', 'done'];

export interface WorkReading {
  readonly state: AgentRunState;
  readonly runs: readonly [AgentRun, ...AgentRun[]];
  readonly isCurrent: boolean;
}

export const workIdentityOf = (run: AgentRun): string =>
  run.work === null ? agentRunKeyOf(run) : agentWorkKeyOf(run.work);

export const eventKeyOf = (state: AgentRunState, event: string): string => `${state}:${event}`;

export const eventKeysOf = ({ state, events }: AgentRun): string[] =>
  (events ?? []).map((event) => eventKeyOf(state, event));

const readingOf = (runs: readonly AgentRun[]): WorkReading[] => {
  const state = PRECEDENCE.find((each) => runs.some((run) => run.state === each));
  const [lead, ...others] = runs
    .filter((run) => run.state === state)
    .sort((left, right) => Date.parse(right.updatedAt) - Date.parse(left.updatedAt));
  if (state === undefined || lead === undefined) {
    return [];
  }
  const isCurrent = runs.every(({ outdatedSince }) => outdatedSince === undefined);
  return [{ state, runs: [lead, ...others], isCurrent }];
};

export const worksOf = (runs: readonly AgentRun[]): ReadonlyMap<string, WorkReading> => {
  const grouped = new Map<string, AgentRun[]>();
  runs.forEach((run) => {
    const identity = workIdentityOf(run);
    grouped.set(identity, [...(grouped.get(identity) ?? []), run]);
  });
  return new Map(
    [...grouped].flatMap(([identity, together]) =>
      readingOf(together).map((reading): [string, WorkReading] => [identity, reading]),
    ),
  );
};
