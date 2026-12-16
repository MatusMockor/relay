import type { MessageRepository } from '../../ports/message-repository';
import type { UnitOfWork } from '../../ports/unit-of-work';
import { BacklogFetches } from './backlog-fetches';
import type { CalendarPartsSink } from './calendar-parts-sink';
import { InboxAncestors } from './inbox-ancestors';
import { IncrementalMessageFetcher } from './incremental-message-fetcher';
import { InitialBacklog } from './initial-backlog';
import { InitialSync } from './initial-sync';
import { MessageFetchSteps, type MessageFetchStepsDeps } from './message-fetch-steps';
import { RelatedMailSearch } from './related-mail-search';
import { remoteMessageSourceOf } from './remote-message-source';
import { RetryOutcomes } from './retry-outcomes';
import { RetryPass } from './retry-pass';
import type { SyncOptions } from './sync-options';
import { TrashRelatives } from './trash-relatives';

export interface MessageFetchersDeps extends MessageFetchStepsDeps {
  readonly messages: MessageRepository;
  readonly unitOfWork: UnitOfWork;
  readonly calendarParts: CalendarPartsSink;
  readonly options: SyncOptions;
}

export interface MessageFetchers {
  readonly incremental: IncrementalMessageFetcher;
  readonly initialSync: InitialSync;
}

export const createMessageFetchers = (deps: MessageFetchersDeps): MessageFetchers => {
  const steps = new MessageFetchSteps(deps);
  const source = remoteMessageSourceOf(deps.options.sourceLimit);
  const search = new RelatedMailSearch({ messages: deps.messages, logger: deps.logger });
  const backlog = new InitialBacklog({
    steps,
    fetches: new BacklogFetches({
      steps,
      reads: { logger: deps.logger, source, limit: deps.options.sourceLimit },
      unitOfWork: deps.unitOfWork,
    }),
    relatives: new TrashRelatives(search),
    ancestors: new InboxAncestors({ messages: deps.messages, search }),
    logger: deps.logger,
    options: deps.options,
  });
  const retries = new RetryPass({
    steps,
    syncRetries: deps.syncRetries,
    messages: deps.messages,
    unitOfWork: deps.unitOfWork,
    outcomes: new RetryOutcomes({
      calendarParts: deps.calendarParts,
      clock: deps.clock,
      logger: deps.logger,
    }),
    source,
  });
  return {
    incremental: new IncrementalMessageFetcher({ steps, options: deps.options, source, retries }),
    initialSync: new InitialSync({
      steps,
      backlog,
      messages: deps.messages,
      syncStates: deps.syncStates,
      calendarParts: deps.calendarParts,
      clock: deps.clock,
      logger: deps.logger,
      options: deps.options,
    }),
  };
};
