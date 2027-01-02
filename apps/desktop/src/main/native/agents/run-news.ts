import type {
  AgentRun,
  AgentRunState,
  AgentSourceKind,
  AgentSourceSnapshot,
} from '@relay/shared/domain';
import { eventKeyOf, workIdentityOf, type WorkReading, worksOf } from './work-reading';

const CLOCK_TOLERANCE_MS = 5 * 60_000;

const UNFINISHED: readonly AgentRunState[] = ['needsMe', 'working'];
const DONE_BY_AGENT: readonly AgentRun['ending'][] = ['finished', 'idle'];
const ENDED_BY_OWNER: readonly AgentRun['ending'][] = ['stopped', 'cancelled', 'interrupted'];

interface KnownWork {
  readonly state: AgentRunState;
  readonly events: ReadonlySet<string>;
  readonly isCurrent: boolean;
  readonly owesEnding: boolean;
}

interface KnownSource {
  readonly readAt: number;
  readonly works: ReadonlyMap<string, KnownWork>;
}

const isVerified = ({ ending }: AgentRun): boolean =>
  DONE_BY_AGENT.includes(ending) || ENDED_BY_OWNER.includes(ending);

const isRecent = ({ updatedAt }: AgentRun, { readAt }: KnownSource): boolean =>
  Date.parse(updatedAt) > readAt - CLOCK_TOLERANCE_MS;

const owesEnding = (
  { state, runs: [lead] }: WorkReading,
  before: KnownWork | undefined,
  source: KnownSource | undefined,
): boolean => {
  if (UNFINISHED.includes(state)) {
    return true;
  }
  if (state !== 'done' || isVerified(lead) || source === undefined) {
    return false;
  }
  return before === undefined ? isRecent(lead, source) : before.owesEnding;
};

const knownOf = (
  now: WorkReading,
  before: KnownWork | undefined,
  source: KnownSource | undefined,
): KnownWork => ({
  state: now.state,
  isCurrent: now.isCurrent,
  owesEnding: owesEnding(now, before, source),
  events: new Set([
    ...(before?.events ?? []),
    ...now.runs.map(eventKeyOf).filter((key) => key !== null),
  ]),
});

const unheardOf = ({ state, runs }: WorkReading, before: KnownWork): AgentRun | null => {
  const isUnheard = (run: AgentRun): boolean => !before.events.has(eventKeyOf(run) ?? '');
  if (before.state !== state) {
    return runs.find(isUnheard) ?? null;
  }
  const isComparable = [...before.events].some((key) => key.startsWith(`${state}:`));
  return isComparable ? (runs.find((run) => run.event !== null && isUnheard(run)) ?? null) : null;
};

const newsOf = (
  now: WorkReading,
  before: KnownWork | undefined,
  source: KnownSource,
): AgentRun | null => {
  const [lead] = now.runs;
  const isDone = now.state === 'done';
  if (!now.isCurrent || now.state === 'working') {
    return null;
  }
  if (isDone && !DONE_BY_AGENT.includes(lead.ending)) {
    return null;
  }
  if (before === undefined) {
    return isRecent(lead, source) ? lead : null;
  }
  if (!before.isCurrent) {
    return null;
  }
  if (isDone) {
    return before.owesEnding ? lead : null;
  }
  return unheardOf(now, before);
};

export class RunNews {
  private readonly known = new Map<AgentSourceKind, KnownSource>();

  take({ source, status, runs, checkedAt }: AgentSourceSnapshot): AgentRun[] {
    if (status !== 'ok') {
      this.forget(source);
      return [];
    }
    const before = this.known.get(source);
    const readings = [...worksOf(runs)];
    this.known.set(source, {
      readAt: Date.parse(checkedAt),
      works: new Map(
        readings.map(([identity, now]) => [
          identity,
          knownOf(now, before?.works.get(identity), before),
        ]),
      ),
    });
    if (before === undefined) {
      return [];
    }
    return readings
      .map(([identity, now]) => newsOf(now, before.works.get(identity), before))
      .filter((run) => run !== null);
  }

  isStill(run: AgentRun): boolean {
    const source = this.known.get(run.source);
    return source === undefined || source.works.get(workIdentityOf(run))?.state === run.state;
  }

  unhear(run: AgentRun): void {
    const source = this.known.get(run.source);
    const identity = workIdentityOf(run);
    const work = source?.works.get(identity);
    if (source === undefined || work === undefined) {
      return;
    }
    const events = new Set([...work.events].filter((key) => key !== eventKeyOf(run)));
    this.known.set(run.source, {
      ...source,
      works: new Map([...source.works, [identity, { ...work, events }]]),
    });
  }

  forget(source: AgentSourceKind): void {
    this.known.delete(source);
  }

  clear(): void {
    this.known.clear();
  }
}
