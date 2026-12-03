import type {
  AiRunnerRegistry,
  CalendarAdapters,
  CalendarFeedResult,
  CalendarFeedSecrets,
} from '@relay/engine';
import type { AiRunnerInfo } from '@relay/shared/domain';

const noFeedSecrets: CalendarFeedSecrets = {
  get: () => Promise.resolve(null),
  set: () => Promise.resolve(),
  delete: () => Promise.resolve(),
};

export const noAiRunners: AiRunnerRegistry = {
  get: () => null,
  list: () => [],
  detectAll: (): Promise<AiRunnerInfo[]> => Promise.resolve([]),
};

export const disabledCalendar: CalendarAdapters = {
  parser: { parse: () => null },
  expander: { expand: () => [], seriesRangeEnd: () => null, isOrphaned: () => false },
  replyBuilder: { build: () => '' },
  feedFetcher: {
    fetch: (): Promise<CalendarFeedResult> => Promise.resolve({ kind: 'not-modified' }),
  },
  feedSecrets: noFeedSecrets,
};
