import type { AgentOverview, AgentRun, AgentSourceKind } from '@relay/shared';
import { z } from 'zod';
import { isOutdated } from '../agents/outdated-runs';
import { runKeyOf } from '../agents/run-key';

export const DONE_VISIBLE_MS = 24 * 60 * 60_000;
export const FINISH_DRIFT_MS = 5 * 60_000;

const CHECK_STEP_MS = 60_000;

const TimestampSchema = z.iso.datetime({ offset: true });

const SeenRunSchema = z.object({
  key: z.string().min(1).max(600),
  finishedAt: TimestampSchema,
  checkedAt: TimestampSchema,
});

const SeenRunsSchema = z.array(SeenRunSchema);

export type SeenRun = z.infer<typeof SeenRunSchema>;
export type SeenRuns = readonly SeenRun[];

export interface SeenMemory {
  readonly seen: SeenRuns;
  readonly followed: ReadonlySet<string>;
}

interface RunReading {
  readonly run: AgentRun;
  readonly checkedAt: string;
}

const HAS_EXACT_FINISH: Readonly<Record<AgentSourceKind, boolean>> = {
  t3: false,
  hermes: false,
  paperclip: true,
};

export const isSeen = (seen: SeenRuns, run: AgentRun): boolean =>
  seen.some(({ key }) => key === runKeyOf(run));

export const prunedSeen = (seen: SeenRuns, now: Date): SeenRuns =>
  seen.filter(({ checkedAt }) => now.getTime() - Date.parse(checkedAt) < DONE_VISIBLE_MS);

const withRecord = (seen: SeenRuns, record: SeenRun, now: Date): SeenRuns =>
  prunedSeen([record, ...seen.filter(({ key }) => key !== record.key)], now);

export const withSeen = (seen: SeenRuns, run: AgentRun, now: Date): SeenRuns =>
  withRecord(
    seen,
    { key: runKeyOf(run), finishedAt: run.updatedAt, checkedAt: now.toISOString() },
    now,
  );

export const withOpenedUnread = (seen: SeenRuns, key: string, now: Date): SeenRuns =>
  withRecord(
    seen,
    {
      key,
      finishedAt: now.toISOString(),
      checkedAt: new Date(now.getTime() - FINISH_DRIFT_MS).toISOString(),
    },
    now,
  );

const finishedAgain = (record: SeenRun, run: AgentRun, isFollowed: boolean): boolean => {
  const finishedAt = Date.parse(run.updatedAt);
  if (finishedAt <= Date.parse(record.finishedAt)) {
    return false;
  }
  return (
    isFollowed ||
    HAS_EXACT_FINISH[run.source] ||
    finishedAt > Date.parse(record.checkedAt) + FINISH_DRIFT_MS
  );
};

const isOlderThan = ({ run, checkedAt }: RunReading, { finishedAt }: SeenRun): boolean =>
  [run.updatedAt, checkedAt].every((time) => Date.parse(time) < Date.parse(finishedAt));

const checkedRecord = (record: SeenRun, { run, checkedAt }: RunReading): SeenRun => {
  const isLater = Date.parse(checkedAt) - Date.parse(record.checkedAt) >= CHECK_STEP_MS;
  if (!isLater && run.updatedAt === record.finishedAt) {
    return record;
  }
  return {
    ...record,
    finishedAt: run.updatedAt,
    checkedAt: isLater ? checkedAt : record.checkedAt,
  };
};

const readingsOf = (overview: AgentOverview): ReadonlyMap<string, RunReading> =>
  new Map(
    overview.flatMap(({ runs, checkedAt }) =>
      runs
        .filter((run) => !isOutdated(run))
        .map((run) => [runKeyOf(run), { run, checkedAt }] as const),
    ),
  );

export const seenAfterReading = (
  { seen, followed }: SeenMemory,
  overview: AgentOverview,
): SeenMemory => {
  const readings = readingsOf(overview);
  const kept = seen.flatMap((record) => {
    const reading = readings.get(record.key);
    if (reading === undefined || isOlderThan(reading, record)) {
      return [record];
    }
    const isOver =
      reading.run.state !== 'done' || finishedAgain(record, reading.run, followed.has(record.key));
    return isOver ? [] : [checkedRecord(record, reading)];
  });
  const isSame =
    kept.length === seen.length && kept.every((record, index) => record === seen[index]);
  return {
    seen: isSame ? seen : kept,
    followed: new Set(kept.map(({ key }) => key).filter((key) => readings.has(key))),
  };
};

export const parseSeenRuns = (stored: string | null): SeenRuns => {
  try {
    const parsed = SeenRunsSchema.safeParse(JSON.parse(stored ?? '[]'));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
};
