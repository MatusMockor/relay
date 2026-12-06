import {
  DEFAULT_HISTORY_OPTIONS,
  type HistoryOptions,
  type SourceFetchLimit,
  type SyncOptions,
} from '@relay/engine';
import { z } from 'zod';

export const LOCAL_INITIAL_WINDOW_DAYS = 14;

const SourceFetchLimitSchema = z
  .object({
    maxSourceBytes: z.number().int().positive(),
    maxBatchBytes: z.number().int().positive(),
  })
  .refine((limit) => limit.maxSourceBytes <= limit.maxBatchBytes, {
    message: 'maxSourceBytes must not exceed maxBatchBytes',
  }) satisfies z.ZodType<SourceFetchLimit>;

export const localSyncOptions = (
  history: Partial<HistoryOptions> | undefined,
  sourceLimit?: SourceFetchLimit,
): Partial<SyncOptions> => ({
  initialWindowDays: LOCAL_INITIAL_WINDOW_DAYS,
  ...(history === undefined ? {} : { history: { ...DEFAULT_HISTORY_OPTIONS, ...history } }),
  ...(sourceLimit === undefined ? {} : { sourceLimit: SourceFetchLimitSchema.parse(sourceLimit) }),
});
