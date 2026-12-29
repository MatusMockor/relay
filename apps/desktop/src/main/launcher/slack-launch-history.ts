import type { Clock, Logger } from '@relay/engine';
import type { ChatConnectionId } from '@relay/shared/domain';
import type { JsonLaunchPreferences } from './persistence/json-launch-preferences';
import type { JsonLaunchRecords } from './persistence/json-launch-records';

const KEEP_UNSETTLED_FOR_MS = 24 * 60 * 60 * 1000;

export interface SlackLaunchHistoryDeps {
  readonly records: Pick<JsonLaunchRecords, 'forget'>;
  readonly preferences: Pick<JsonLaunchPreferences, 'forget'>;
  readonly clock: Clock;
  readonly logger: Logger;
}

export class SlackLaunchHistory {
  constructor(private readonly deps: SlackLaunchHistoryDeps) {}

  async forget(connectionId: ChatConnectionId): Promise<void> {
    const { clock, logger, preferences, records } = this.deps;
    const group = { kind: 'slack', prefix: `${connectionId}:` } as const;
    const keepSince = new Date(clock.now().getTime() - KEEP_UNSETTLED_FOR_MS);
    const results = await Promise.allSettled([
      records.forget(group, keepSince),
      preferences.forget(group),
    ]);
    for (const result of results) {
      if (result.status === 'rejected') {
        logger.warn('Launch history of a disconnected Slack was not removed', {
          error: result.reason as unknown,
        });
      }
    }
  }
}
