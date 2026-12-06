import type { SyncRetry } from '../../model/sync-retry';
import type { MessageRepository } from '../../ports/message-repository';
import type { SyncRetryRepository } from '../../ports/sync-retry-repository';
import type { UnitOfWork } from '../../ports/unit-of-work';
import type { MessageFetchSteps } from './message-fetch-steps';
import { fetchedUid, type RemoteMessageSource } from './remote-message-source';
import type { RetryOutcome, RetryOutcomes, RetryScope } from './retry-outcomes';
import { retryDue } from './retry-schedule';
import { errorMessage } from '../shared/mail-provider-sessions';
import type { CalendarReadResult } from './summary-effects';
import type { MailboxPass } from './mailbox-pass';
import type { SyncContext } from './sync-context';
import { UidValidityChangedError } from '../../errors';
import { CalendarRetryBudget } from './calendar-retry-budget';

export interface RetryPassDeps {
  readonly steps: MessageFetchSteps;
  readonly syncRetries: SyncRetryRepository;
  readonly messages: MessageRepository;
  readonly unitOfWork: UnitOfWork;
  readonly outcomes: RetryOutcomes;
  readonly source: RemoteMessageSource;
}

type Collected = readonly RetryOutcome[] | null;

const deferred = (entries: readonly SyncRetry[]): RetryOutcome[] =>
  entries.map((entry) => ({ kind: 'defer', entry }));

export class RetryPass {
  constructor(private readonly deps: RetryPassDeps) {}

  async run(context: SyncContext, pass: MailboxPass, holdCalendar: boolean): Promise<void> {
    const scope: RetryScope = { context, pass, holdCalendar };
    const listed = await this.deps.syncRetries.list(pass.mailbox.id, pass.status.uidValidity);
    const due = listed.filter((entry) => retryDue(entry.passes + 1));
    const messages = await this.retryMessages(
      scope,
      due.filter((entry) => entry.kind === 'message'),
    );
    if (messages === null) {
      return;
    }
    const calendar = await this.retryCalendars(
      scope,
      due.filter((entry) => entry.kind === 'calendar'),
    );
    if (calendar === null) {
      return;
    }
    await this.deps.unitOfWork.run((repositories) =>
      this.deps.outcomes.apply(repositories, scope, listed, [...messages, ...calendar]),
    );
  }

  private async retryMessages(
    scope: RetryScope,
    entries: readonly SyncRetry[],
  ): Promise<Collected> {
    if (entries.length === 0) {
      return [];
    }
    const { context, pass, holdCalendar } = scope;
    const byUid = new Map(entries.map((entry) => [entry.uid, entry]));
    const outcomes: RetryOutcome[] = [];
    const seen = new Set<number>();
    let batchFailures = 0;
    const items = this.deps.source.uids(
      context.provider,
      pass.mailbox.path,
      pass.status.uidValidity,
      [...byUid.keys()],
    );
    for await (const item of items) {
      const entry = byUid.get(fetchedUid(item));
      if (entry === undefined) {
        continue;
      }
      seen.add(entry.uid);
      if (item.kind === 'failed') {
        batchFailures += item.scope === 'batch' ? 1 : 0;
        outcomes.push({ kind: 'failed', entry, reason: item.reason });
        continue;
      }
      await this.deps.steps.ingestItem(context, pass, item, {
        publish: true,
        live: true,
        holdCalendar,
      });
      outcomes.push({ kind: 'remove', entry });
    }
    if (batchFailures > 0 && batchFailures === outcomes.length) {
      return null;
    }
    const gone = entries.filter((entry) => !seen.has(entry.uid));
    return [...outcomes, ...gone.map((entry): RetryOutcome => ({ kind: 'remove', entry }))];
  }

  private async retryCalendars(
    scope: RetryScope,
    entries: readonly SyncRetry[],
  ): Promise<Collected> {
    const outcomes: RetryOutcome[] = [];
    const budget = new CalendarRetryBudget();
    for (const [position, entry] of entries.entries()) {
      if (budget.full()) {
        return [...outcomes, ...deferred(entries.slice(position))];
      }
      const outcome = await this.retryCalendar(scope, entry);
      if (outcome === null) {
        return null;
      }
      if (!budget.take(outcome)) {
        return [...outcomes, ...deferred(entries.slice(position))];
      }
      outcomes.push(outcome);
    }
    return outcomes;
  }

  private async retryCalendar(scope: RetryScope, entry: SyncRetry): Promise<RetryOutcome | null> {
    const { context, pass } = scope;
    const message =
      entry.messageId === null
        ? null
        : await this.deps.messages.findById(context.userId, entry.messageId);
    if (message === null) {
      return { kind: 'remove', entry };
    }
    const read = await context.provider
      .fetchCalendarParts(pass.mailbox.path, entry.uid, { uidValidity: entry.uidValidity })
      .then(
        (parts): CalendarReadResult => ({ parts }),
        (error: unknown): CalendarReadResult | null =>
          error instanceof UidValidityChangedError ? null : { failure: errorMessage(error) },
      );
    if (read === null) {
      return null;
    }
    if ('failure' in read) {
      return { kind: 'failed', entry, reason: read.failure };
    }
    const parts = read.parts ?? [];
    if (parts.length === 0) {
      return { kind: 'remove', entry };
    }
    return { kind: 'claim', entry, message, parts };
  }
}
