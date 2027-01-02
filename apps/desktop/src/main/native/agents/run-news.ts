import {
  type AgentRun,
  agentRunKeyOf,
  type AgentRunState,
  type AgentSourceKind,
  type AgentSourceSnapshot,
  agentWorkKeyOf,
} from '@relay/shared/domain';

const CLOCK_TOLERANCE_MS = 5 * 60_000;

const PRECEDENCE: readonly AgentRunState[] = ['needsMe', 'working', 'failed', 'done'];
const UNFINISHED: readonly AgentRunState[] = ['needsMe', 'working'];
const ENDED_BY_OWNER: readonly AgentRun['ending'][] = ['stopped', 'cancelled', 'interrupted'];

interface KnownWork {
  readonly run: AgentRun;
  readonly needs: ReadonlySet<string | null>;
  readonly isCurrent: boolean;
}

interface KnownSource {
  readonly readAt: number;
  readonly works: ReadonlyMap<string, KnownWork>;
}

export const workIdentityOf = (run: AgentRun): string =>
  run.work === null ? agentRunKeyOf(run) : agentWorkKeyOf(run.work);

const leadOf = (runs: readonly AgentRun[]): AgentRun | undefined =>
  PRECEDENCE.flatMap((state) =>
    runs
      .filter((run) => run.state === state)
      .sort((left, right) => Date.parse(right.updatedAt) - Date.parse(left.updatedAt)),
  )[0];

const knownWorkOf = (runs: readonly AgentRun[]): KnownWork[] => {
  const run = leadOf(runs);
  if (run === undefined) {
    return [];
  }
  const needs = runs
    .filter(({ state }) => state === 'needsMe')
    .map(({ need }) => need?.text ?? null);
  return [
    {
      run,
      needs: new Set(needs),
      isCurrent: runs.every((each) => each.outdatedSince === undefined),
    },
  ];
};

const worksOf = (runs: readonly AgentRun[]): ReadonlyMap<string, KnownWork> => {
  const grouped = new Map<string, AgentRun[]>();
  runs.forEach((run) => {
    const identity = workIdentityOf(run);
    grouped.set(identity, [...(grouped.get(identity) ?? []), run]);
  });
  return new Map(
    [...grouped].flatMap(([identity, together]) =>
      knownWorkOf(together).map((work): [string, KnownWork] => [identity, work]),
    ),
  );
};

const asksSomethingElse = (before: KnownWork, now: KnownWork): boolean =>
  now.run.state === 'needsMe' &&
  !before.needs.has(null) &&
  [...now.needs].some((need) => need !== null && !before.needs.has(need));

const isNews = (source: KnownSource, identity: string, now: KnownWork): boolean => {
  const { run } = now;
  const before = source.works.get(identity);
  if (!now.isCurrent || run.state === 'working' || ENDED_BY_OWNER.includes(run.ending)) {
    return false;
  }
  if (before === undefined) {
    return Date.parse(run.updatedAt) > source.readAt - CLOCK_TOLERANCE_MS;
  }
  if (!before.isCurrent) {
    return false;
  }
  if (before.run.state === run.state) {
    return asksSomethingElse(before, now);
  }
  return run.state !== 'done' || UNFINISHED.includes(before.run.state);
};

export class RunNews {
  private readonly known = new Map<AgentSourceKind, KnownSource>();

  take({ source, status, runs, checkedAt }: AgentSourceSnapshot): AgentRun[] {
    if (status !== 'ok') {
      this.forget(source);
      return [];
    }
    const before = this.known.get(source);
    const works = worksOf(runs);
    this.known.set(source, { readAt: Date.parse(checkedAt), works });
    if (before === undefined) {
      return [];
    }
    return [...works]
      .filter(([identity, work]) => isNews(before, identity, work))
      .map(([, { run }]) => run);
  }

  isStill(run: AgentRun): boolean {
    const source = this.known.get(run.source);
    return source === undefined || source.works.get(workIdentityOf(run))?.run.state === run.state;
  }

  forget(source: AgentSourceKind): void {
    this.known.delete(source);
  }

  clear(): void {
    this.known.clear();
  }
}
