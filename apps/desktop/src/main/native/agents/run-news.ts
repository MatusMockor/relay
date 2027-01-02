import type { AgentRun, AgentSourceKind, AgentSourceSnapshot } from '@relay/shared/domain';
import {
  isDoneByAgent,
  isRecent,
  type KnownSource,
  type KnownWork,
  knownWorkOf,
  withExpiredWait,
} from './known-work';
import { withNewEvents } from './new-events';
import { eventKeysOf, workIdentityOf, type WorkReading, worksOf } from './work-reading';

const unheardOf = ({ state, runs }: WorkReading, before: KnownWork): AgentRun | null => {
  const news = runs.map((run) => withNewEvents(run, before.events)).find((run) => run !== null);
  if (before.verifiedState !== state) {
    return news ?? runs.find(({ events }) => !events?.length) ?? null;
  }
  const isComparable =
    before.isNamed || [...before.events].some((key) => key.startsWith(`${state}:`));
  return isComparable ? (news ?? null) : null;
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
  if (isDone && !isDoneByAgent(lead)) {
    return null;
  }
  if (before === undefined) {
    return isRecent(lead, source) ? (withNewEvents(lead, new Set()) ?? lead) : null;
  }
  if (!before.isCurrent) {
    return null;
  }
  if (isDone) {
    return before.owesEnding ? lead : null;
  }
  if (now.state === 'failed' && before.verifiedState === null && !before.owesEnding) {
    return null;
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
    const readAt = Date.parse(checkedAt);
    const readings = [...worksOf(runs)].map(([identity, now]) => ({
      identity,
      now,
      earlier: withExpiredWait(before?.works.get(identity), readAt),
    }));
    this.known.set(source, {
      readAt,
      works: new Map(
        readings.map(({ identity, now, earlier }) => [
          identity,
          knownWorkOf(now, earlier, before, readAt),
        ]),
      ),
    });
    if (before === undefined) {
      return [];
    }
    return readings
      .map(({ now, earlier }) => newsOf(now, earlier, before))
      .filter((run) => run !== null);
  }

  isStill(run: AgentRun): boolean {
    const source = this.known.get(run.source);
    if (source === undefined) {
      return true;
    }
    const work = source.works.get(workIdentityOf(run));
    const keys = eventKeysOf(run);
    return (
      work?.verifiedState === run.state &&
      (keys.length === 0 || !work.isNamed || keys.some((key) => work.open.has(key)))
    );
  }

  unhear(run: AgentRun): void {
    const source = this.known.get(run.source);
    const identity = workIdentityOf(run);
    const work = source?.works.get(identity);
    if (source === undefined || work === undefined) {
      return;
    }
    const dropped = new Set(eventKeysOf(run));
    const events = new Set([...work.events].filter((key) => !dropped.has(key)));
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
