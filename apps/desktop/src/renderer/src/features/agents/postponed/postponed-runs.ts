import { type AgentOverview, type AgentRun, AgentRunStateSchema } from '@relay/shared';
import { z } from 'zod';
import { isOutdated } from '../outdated-runs';
import { runKeyOf } from '../run-key';
import { endedAgain, isOutcomePending } from '../run-finish';

const CHECK_STEP_MS = 60_000;
const KEPT_MS = 30 * 24 * 60 * 60_000;
const RETURN_HOUR = 8;

const TimestampSchema = z.iso.datetime({ offset: true });

const PostponedRunSchema = z.object({
  key: z.string().min(1).max(600),
  state: AgentRunStateSchema,
  mark: z.string().max(40),
  until: TimestampSchema.nullable(),
  finishedAt: TimestampSchema,
  checkedAt: TimestampSchema,
});

export const PostponedRunsSchema = z.array(PostponedRunSchema);

export type PostponedRun = z.infer<typeof PostponedRunSchema>;
export type PostponedRuns = readonly PostponedRun[];

const HASH_START = 0xcbf29ce484222325n;
const HASH_STEP = 0x100000001b3n;

const hashOf = (text: string): string =>
  new TextEncoder()
    .encode(text)
    .reduce((hash, byte) => BigInt.asUintN(64, (hash ^ BigInt(byte)) * HASH_STEP), HASH_START)
    .toString(36);

const markOf = ({ state, need, detail }: AgentRun): string =>
  hashOf(JSON.stringify([state, need, state === 'failed' ? detail : null]));

const isChanged = (record: PostponedRun, run: AgentRun): boolean => {
  if (record.state === 'failed' && isOutcomePending(record, run)) {
    return false;
  }
  if (record.mark !== markOf(run)) {
    return true;
  }
  return run.state === 'needsMe'
    ? Date.parse(run.updatedAt) > Date.parse(record.finishedAt)
    : endedAgain(record, run);
};

export const canPostpone = ({ state }: AgentRun): boolean =>
  state === 'needsMe' || state === 'failed';

export const canHide = ({ state }: AgentRun): boolean => state === 'failed';

export const tomorrowMorning = (now: Date): Date =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, RETURN_HOUR);

export const withPostponedRun = (
  records: PostponedRuns,
  run: AgentRun,
  until: Date | null,
  now: Date,
): PostponedRuns => {
  const key = runKeyOf(run);
  return [
    ...records.filter((record) => record.key !== key),
    {
      key,
      state: run.state,
      mark: markOf(run),
      until: until?.toISOString() ?? null,
      finishedAt: run.updatedAt,
      checkedAt: now.toISOString(),
    },
  ];
};

export const withoutPostponedRun = (records: PostponedRuns, key: string): PostponedRuns =>
  records.filter((record) => record.key !== key);

const isOver = ({ until, checkedAt }: PostponedRun, now: Date): boolean =>
  until === null
    ? now.getTime() - Date.parse(checkedAt) > KEPT_MS
    : Date.parse(until) <= now.getTime();

export const postponedRecord = (
  records: PostponedRuns,
  run: AgentRun,
  now: Date,
): PostponedRun | null => {
  const key = runKeyOf(run);
  const record = records.find((candidate) => candidate.key === key);
  return record === undefined || isOver(record, now) || isChanged(record, run) ? null : record;
};

const checkedRecord = (record: PostponedRun, run: AgentRun, checkedAt: string): PostponedRun =>
  Date.parse(checkedAt) - Date.parse(record.checkedAt) < CHECK_STEP_MS
    ? record
    : { ...record, checkedAt, finishedAt: run.updatedAt };

export const postponedAfterReading = (
  records: PostponedRuns,
  overview: AgentOverview,
  now: Date,
): PostponedRuns => {
  const readings = new Map(
    overview.flatMap(({ runs, checkedAt }) =>
      runs
        .filter((run) => !isOutdated(run))
        .map((run) => [runKeyOf(run), { run, checkedAt }] as const),
    ),
  );
  const kept = records.flatMap((record) => {
    const reading = readings.get(record.key);
    if (isOver(record, now)) {
      return [];
    }
    if (reading === undefined) {
      return [record];
    }
    return isChanged(record, reading.run)
      ? []
      : [checkedRecord(record, reading.run, reading.checkedAt)];
  });
  const isSame =
    kept.length === records.length && kept.every((record, index) => record === records[index]);
  return isSame ? records : kept;
};
