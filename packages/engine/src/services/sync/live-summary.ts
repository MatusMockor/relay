import type { Message } from '@relay/shared/domain';
import type { RemoteMessageSummary } from '../../model/remote-mail';
import type { Clock } from '../../ports/clock';
import type { MessageParser } from '../../ports/message-parser';
import type { Repositories } from '../../ports/repositories';
import { summaryMessage } from './history/summary-message';
import type { FetchedMessage, IngestTarget } from './ingest-target';
import type { CalendarRead, SummaryEffects } from './summary-effects';

export interface LiveSummaryDeps {
  readonly parser: MessageParser;
  readonly clock: Clock;
}

const NO_CALENDAR: CalendarRead = () => Promise.resolve(null);

export const calendarReadOf = (target: IngestTarget): CalendarRead => {
  const { remote } = target;
  return remote === undefined ? NO_CALENDAR : (uid) => remote.calendarParts(uid);
};

const calendarRetry =
  (deps: LiveSummaryDeps, target: IngestTarget, summary: RemoteMessageSummary, reason: string) =>
  async (repositories: Repositories, message: Message): Promise<void> => {
    if (target.remote === undefined) {
      return;
    }
    await repositories.syncRetries.record({
      accountId: target.account.id,
      mailboxId: target.mailbox.id,
      kind: 'calendar',
      uidValidity: target.remote.uidValidity,
      uid: summary.uid,
      messageId: message.id,
      retries: 0,
      passes: 0,
      reason,
      updatedAt: deps.clock.now().toISOString(),
    });
  };

export const liveSummaryFetch = (
  deps: LiveSummaryDeps,
  target: IngestTarget,
  summary: RemoteMessageSummary,
  effects: SummaryEffects,
): FetchedMessage => ({
  remote: summary,
  source: null,
  bodyState: 'remote',
  supply: effects.gates,
  parse: async () => ({
    ...(await summaryMessage(deps.parser, summary, { keepHeaders: true })),
    calendarParts: [...effects.calendarParts],
  }),
  ...(effects.calendarDeferred
    ? { afterPlace: calendarRetry(deps, target, summary, effects.deferredReason ?? '') }
    : {}),
});
