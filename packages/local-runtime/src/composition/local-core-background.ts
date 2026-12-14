import type { EngineServices } from '@relay/engine';
import type { RealtimeEvent } from '@relay/shared/realtime';
import type { AiLocationGate } from '../ai/ai-location-gate';
import { HistoryProgressSource } from '../background/history/history-progress-source';
import { relayHistoryState } from '../background/history/history-state-relay';
import { createLocalBackground, type LocalBackground } from '../background/local-background';
import type { EventHub } from '../events/event-hub';
import type { LocalCoreInput } from './local-core-input';
import { createLocalDueJobs } from './local-due-jobs';

export interface LocalCoreBackgroundDeps {
  readonly services: EngineServices;
  readonly hub: EventHub<RealtimeEvent>;
  readonly aiGate: AiLocationGate;
}

export interface LocalCoreBackground {
  readonly background: LocalBackground;
  readonly history: HistoryProgressSource;
}

export const createLocalCoreBackground = (
  input: LocalCoreInput,
  { services, hub, aiGate }: LocalCoreBackgroundDeps,
): LocalCoreBackground => {
  const { userId } = input;
  const background = createLocalBackground({
    listAccounts: () => services.accounts.list(userId),
    syncAccount: async (accountId) => {
      await services.sync.syncAccount(userId, accountId);
    },
    interruptConnections: () => services.sync.interruptConnections(),
    backfillHistory: (accountId) => services.sync.backfillHistory(userId, accountId),
    onHistoryState: relayHistoryState({
      progress: () => history,
      hub,
      clock: input.clock,
      logger: input.logger,
    }),
    ...(input.historyCadence === undefined ? {} : { historyCadence: input.historyCadence }),
    watcher: { watch: (accountId) => services.sync.watchAccount(userId, accountId) },
    dueJobs: createLocalDueJobs(services, aiGate, userId),
    offlineWindow: {
      settings: input.deviceSettings,
      evict: () => services.bodyRetention.evictDue(userId),
    },
    hub,
    power: input.power,
    timers: input.timers,
    clock: input.clock,
    logger: input.logger,
  });
  const history = new HistoryProgressSource(
    () => services.sync.historyProgress(userId),
    background.history,
  );
  return { background, history };
};
