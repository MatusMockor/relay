import type { AgentOverview, AgentRun, AgentSourceSnapshot } from '@relay/shared';
import { AgentRunStateSchema, AgentSourceKindSchema } from '@relay/shared';
import { z } from 'zod';
import { isOutdated } from '../../agents/outdated-runs';
import { endedAgain, isOutcomePending } from '../../agents/run-finish';
import { runKeyOf } from '../../agents/run-key';

export const CHECK_GAP_MS = 60 * 60_000;
const KEPT_MS = 30 * 24 * 60 * 60_000;

const TimestampSchema = z.iso.datetime({ offset: true });
const RoundSchema = z.number().int().positive();

const KnownRunSchema = z.object({
  key: z.string().min(1).max(600),
  state: AgentRunStateSchema,
  finishedAt: TimestampSchema,
  checkedAt: TimestampSchema,
  round: RoundSchema,
});

export const LastCheckSchema = z.object({
  round: RoundSchema,
  presentAt: TimestampSchema,
  sources: z.array(
    z.object({
      source: AgentSourceKindSchema,
      since: RoundSchema,
      runs: z.array(KnownRunSchema),
    }),
  ),
});

type KnownRun = z.infer<typeof KnownRunSchema>;
export type LastCheck = z.infer<typeof LastCheckSchema>;
type KnownSource = LastCheck['sources'][number];

export const withPresence = (check: LastCheck | null, now: Date): LastCheck => {
  const presentAt = now.toISOString();
  if (check === null) {
    return { round: 1, presentAt, sources: [] };
  }
  const isNext = now.getTime() - Date.parse(check.presentAt) >= CHECK_GAP_MS;
  return { ...check, presentAt, round: isNext ? check.round + 1 : check.round };
};

const isChanged = (known: KnownRun, run: AgentRun): boolean => {
  if (known.state === 'failed' && isOutcomePending(known, run)) {
    return false;
  }
  return known.state !== run.state || (run.state !== 'needsMe' && endedAgain(known, run));
};

const isTooOld = ({ checkedAt }: KnownRun, now: Date): boolean =>
  now.getTime() - Date.parse(checkedAt) > KEPT_MS;

const confirmedRuns = ({ runs }: AgentSourceSnapshot): ReadonlyMap<string, AgentRun> =>
  new Map(runs.filter((run) => !isOutdated(run)).map((run) => [runKeyOf(run), run]));

const unchangedRuns = (
  known: KnownSource,
  runs: ReadonlyMap<string, AgentRun>,
  now: Date,
): KnownRun[] =>
  known.runs.filter((record) => {
    const run = runs.get(record.key);
    return run === undefined ? !isTooOld(record, now) : !isChanged(record, run);
  });

const sameLength = (known: KnownSource, runs: KnownRun[]): KnownSource =>
  runs.length === known.runs.length ? known : { ...known, runs };

const readSource = (known: KnownSource, snapshot: AgentSourceSnapshot, now: Date): KnownSource =>
  sameLength(known, unchangedRuns(known, confirmedRuns(snapshot), now));

const isRemoved = (source: KnownSource['source'], overview: AgentOverview): boolean =>
  overview.some((snapshot) => snapshot.source === source && snapshot.status === 'notConfigured');

const confirmedOf = (
  overview: AgentOverview,
  source: KnownSource['source'],
): AgentSourceSnapshot | undefined =>
  overview.find((snapshot) => snapshot.source === source && snapshot.status === 'ok');

export const checkAfterReading = (
  check: LastCheck,
  overview: AgentOverview,
  now: Date,
): LastCheck => {
  const sources = check.sources
    .filter(({ source }) => !isRemoved(source, overview))
    .map((known) => {
      const snapshot = confirmedOf(overview, known.source);
      return snapshot === undefined ? known : readSource(known, snapshot, now);
    });
  const isSame =
    sources.length === check.sources.length &&
    sources.every((known, index) => known === check.sources[index]);
  return isSame ? check : { ...check, sources };
};

const noticedSource = (
  known: KnownSource,
  snapshot: AgentSourceSnapshot,
  round: number,
): KnownSource => {
  const keys = new Set(known.runs.map(({ key }) => key));
  const added = [...confirmedRuns(snapshot)]
    .filter(([key]) => !keys.has(key))
    .map(([key, { state, updatedAt }]) => ({
      key,
      state,
      finishedAt: updatedAt,
      checkedAt: snapshot.checkedAt,
      round,
    }));
  return sameLength(known, [...known.runs, ...added]);
};

export const checkAfterLook = (
  before: LastCheck | null,
  overview: AgentOverview,
  now: Date,
): LastCheck => {
  const check = checkAfterReading(withPresence(before, now), overview, now);
  const { round } = check;
  const confirmed = overview.filter(({ status }) => status === 'ok');
  const added = confirmed
    .filter(({ source }) => !check.sources.some((known) => known.source === source))
    .map(({ source }): KnownSource => ({ source, since: round, runs: [] }));
  return {
    ...check,
    sources: [...check.sources, ...added].map((known) => {
      const snapshot = confirmedOf(confirmed, known.source);
      return snapshot === undefined ? known : noticedSource(known, snapshot, round);
    }),
  };
};

export const newsKeys = (check: LastCheck | null, overview: AgentOverview): ReadonlySet<string> => {
  const keys = check?.sources
    .filter(({ since }) => since < check.round)
    .flatMap((known) => {
      const snapshot = confirmedOf(overview, known.source);
      const old = new Map(
        known.runs.filter(({ round }) => round < check.round).map((run) => [run.key, run]),
      );
      return snapshot === undefined
        ? []
        : [...confirmedRuns(snapshot)]
            .filter(([key, run]) => {
              const record = old.get(key);
              return record === undefined || isChanged(record, run);
            })
            .map(([key]) => key);
    });
  return new Set(keys);
};
