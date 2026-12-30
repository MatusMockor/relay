import type { AgentRun } from '@relay/shared';
import { z } from 'zod';
import { runKeyOf } from '../agents/run-key';

export const DONE_VISIBLE_MS = 24 * 60 * 60_000;
export const MAX_SEEN_RUNS = 500;

const SeenRunsSchema = z.array(
  z.object({ key: z.string().min(1).max(600), finishedAt: z.iso.datetime({ offset: true }) }),
);

export type SeenRuns = z.infer<typeof SeenRunsSchema>;

export const isSeen = (seen: SeenRuns, run: AgentRun): boolean =>
  seen.some(({ key, finishedAt }) => key === runKeyOf(run) && finishedAt === run.updatedAt);

export const prunedSeen = (seen: SeenRuns, now: Date): SeenRuns =>
  seen
    .filter(({ finishedAt }) => now.getTime() - Date.parse(finishedAt) < DONE_VISIBLE_MS)
    .slice(0, MAX_SEEN_RUNS);

export const withSeen = (seen: SeenRuns, run: AgentRun, now: Date): SeenRuns => {
  const key = runKeyOf(run);
  const others = seen.filter((item) => item.key !== key);
  return prunedSeen([{ key, finishedAt: run.updatedAt }, ...others], now);
};

export const parseSeenRuns = (stored: string | null): SeenRuns => {
  try {
    const parsed = SeenRunsSchema.safeParse(JSON.parse(stored ?? '[]'));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
};
