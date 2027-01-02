import type { AgentRun, AgentSourceKind, AgentWorkDetail } from '@relay/shared';

const CLOCK_DRIFT_MS = 5_000;

type ProvenFrom = (run: AgentRun) => number;

const PROVEN_FROM: Readonly<Record<AgentSourceKind, ProvenFrom>> = {
  t3: ({ updatedAt }) => Date.parse(updatedAt),
  hermes: ({ updatedAt }) => Date.parse(updatedAt) - CLOCK_DRIFT_MS,
  paperclip: ({ startedAt }) => (startedAt === null ? 0 : Date.parse(startedAt)),
};

const SHOWS_END: ReadonlySet<AgentWorkDetail['state']> = new Set(['done', 'needsMe']);

const newestIn = ({ updatedAt, entries }: AgentWorkDetail): number =>
  entries.reduce(
    (newest, { at }) => (at === null ? newest : Math.max(newest, Date.parse(at))),
    Date.parse(updatedAt),
  );

export const showsFinish = (detail: AgentWorkDetail, run: AgentRun): boolean =>
  run.state === 'done' &&
  !detail.working &&
  SHOWS_END.has(detail.state) &&
  newestIn(detail) >= PROVEN_FROM[run.source](run);
