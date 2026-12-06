import type { Message } from '@relay/shared/domain';
import type { SyncRetry } from '../../model/sync-retry';
import type { Clock } from '../../ports/clock';
import type { Logger } from '../../ports/logger';
import type { Repositories } from '../../ports/repositories';
import type { CalendarPartsSink } from './calendar-parts-sink';
import type { MailboxPass } from './mailbox-pass';
import { RETRY_WARN_AFTER } from './retry-schedule';
import type { SyncContext } from './sync-context';

const retryKey = (entry: SyncRetry): string => `${entry.kind}:${String(entry.uid)}`;

export type RetryOutcome =
  | { readonly kind: 'failed'; readonly entry: SyncRetry; readonly reason: string }
  | { readonly kind: 'remove'; readonly entry: SyncRetry }
  | { readonly kind: 'defer'; readonly entry: SyncRetry }
  | {
      readonly kind: 'claim';
      readonly entry: SyncRetry;
      readonly message: Message;
      readonly parts: readonly string[];
    };

export interface RetryOutcomesDeps {
  readonly calendarParts: CalendarPartsSink;
  readonly clock: Clock;
  readonly logger: Logger;
}

export interface RetryScope {
  readonly context: SyncContext;
  readonly pass: MailboxPass;
  readonly holdCalendar: boolean;
}

export class RetryOutcomes {
  constructor(private readonly deps: RetryOutcomesDeps) {}

  async apply(
    repositories: Repositories,
    scope: RetryScope,
    started: readonly SyncRetry[],
    outcomes: readonly RetryOutcome[],
  ): Promise<void> {
    const at = this.deps.clock.now().toISOString();
    for (const outcome of outcomes) {
      await this.applyOne(repositories, scope, outcome, at);
    }
    const created = await this.createdDuring(repositories, scope.pass, started);
    const deferred = outcomes.filter((outcome) => outcome.kind === 'defer');
    await repositories.syncRetries.countPass(scope.pass.mailbox.id);
    for (const entry of [...created, ...deferred.map((outcome) => outcome.entry)]) {
      await repositories.syncRetries.record(entry);
    }
  }

  private async createdDuring(
    repositories: Repositories,
    pass: MailboxPass,
    started: readonly SyncRetry[],
  ): Promise<SyncRetry[]> {
    const known = new Set(started.map(retryKey));
    const current = await repositories.syncRetries.list(pass.mailbox.id, pass.status.uidValidity);
    return current.filter((entry) => !known.has(retryKey(entry)));
  }

  private async applyOne(
    repositories: Repositories,
    scope: RetryScope,
    outcome: RetryOutcome,
    at: string,
  ): Promise<void> {
    const { entry } = outcome;
    if (outcome.kind === 'defer') {
      return;
    }
    if (outcome.kind === 'failed') {
      await repositories.syncRetries.record(this.failedAgain(entry, outcome.reason, at));
      return;
    }
    if (outcome.kind === 'claim') {
      await this.claimInvite(repositories, scope, outcome.message, outcome.parts, at);
    }
    await repositories.syncRetries.remove(entry.mailboxId, entry.kind, [entry.uid]);
  }

  private async claimInvite(
    repositories: Repositories,
    scope: RetryScope,
    message: Message,
    parts: readonly string[],
    at: string,
  ): Promise<void> {
    if (!(await repositories.messages.claimInviteGate(message.id, at))) {
      return;
    }
    await this.deps.calendarParts.queue(repositories.pendingWork, {
      account: scope.context.account,
      mailboxRole: scope.pass.role,
      messageId: message.id,
      threadId: message.threadId,
      parts,
      publish: true,
      hold: scope.holdCalendar,
    });
  }

  private failedAgain(entry: SyncRetry, reason: string, at: string): SyncRetry {
    const retries = entry.retries + 1;
    if (retries === RETRY_WARN_AFTER) {
      this.deps.logger.warn('A message keeps failing to sync, retrying it with backoff', {
        accountId: entry.accountId,
        mailboxId: entry.mailboxId,
        kind: entry.kind,
        uid: entry.uid,
        error: reason,
      });
    }
    return { ...entry, retries, reason, updatedAt: at };
  }
}
