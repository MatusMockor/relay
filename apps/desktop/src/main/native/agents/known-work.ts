import type { AgentRun, AgentRunState } from '@relay/shared/domain';
import { eventKeysOf, type WorkReading } from './work-reading';

const CLOCK_TOLERANCE_MS = 5 * 60_000;
const VERIFICATION_LIMIT_MS = 10 * 60_000;

const DONE_BY_AGENT: readonly AgentRun['ending'][] = ['finished', 'idle'];
const ENDED_BY_OWNER: readonly AgentRun['ending'][] = ['stopped', 'cancelled', 'interrupted'];

export interface KnownWork {
  readonly verifiedState: AgentRunState | null;
  readonly unverifiedSince: number | null;
  readonly events: ReadonlySet<string>;
  readonly open: ReadonlySet<string>;
  readonly isNamed: boolean;
  readonly isCurrent: boolean;
  readonly owesEnding: boolean;
}

export interface KnownSource {
  readonly readAt: number;
  readonly works: ReadonlyMap<string, KnownWork>;
}

export const isDoneByAgent = ({ ending }: AgentRun): boolean => DONE_BY_AGENT.includes(ending);

export const isRecent = ({ updatedAt }: AgentRun, { readAt }: KnownSource): boolean =>
  Date.parse(updatedAt) > readAt - CLOCK_TOLERANCE_MS;

const isUnverified = ({ state, runs: [lead] }: WorkReading): boolean =>
  state === 'done' && !isDoneByAgent(lead) && !ENDED_BY_OWNER.includes(lead.ending);

const isSettled = (state: AgentRunState | null): boolean => state === 'failed' || state === 'done';

const eventsOf = (
  { runs }: WorkReading,
  before: KnownWork | undefined,
): Pick<KnownWork, 'events' | 'open' | 'isNamed'> => {
  const open = new Set(runs.flatMap(eventKeysOf));
  return {
    events: new Set([...(before?.events ?? []), ...open]),
    open,
    isNamed: runs.every(({ events }) => events !== null),
  };
};

const unverifiedWork = (
  now: WorkReading,
  before: KnownWork | undefined,
  source: KnownSource | undefined,
  readAt: number,
): KnownWork => {
  const common = {
    unverifiedSince: before?.unverifiedSince ?? readAt,
    ...eventsOf(now, before),
    isCurrent: now.isCurrent,
  };
  if (before === undefined) {
    const owesEnding = source !== undefined && isRecent(now.runs[0], source);
    return { ...common, verifiedState: null, owesEnding };
  }
  const verifiedState = isSettled(before.verifiedState) ? before.verifiedState : null;
  return { ...common, verifiedState, owesEnding: before.owesEnding };
};

export const knownWorkOf = (
  now: WorkReading,
  before: KnownWork | undefined,
  source: KnownSource | undefined,
  readAt: number,
): KnownWork => {
  if (isUnverified(now)) {
    return unverifiedWork(now, before, source, readAt);
  }
  return {
    verifiedState: now.state,
    unverifiedSince: null,
    ...eventsOf(now, before),
    isCurrent: now.isCurrent,
    owesEnding: !isSettled(now.state),
  };
};

export const withExpiredWait = (
  work: KnownWork | undefined,
  readAt: number,
): KnownWork | undefined => {
  if (work === undefined || work.unverifiedSince === null) {
    return work;
  }
  const isExpired = readAt - work.unverifiedSince > VERIFICATION_LIMIT_MS;
  return isExpired ? { ...work, owesEnding: false } : work;
};
