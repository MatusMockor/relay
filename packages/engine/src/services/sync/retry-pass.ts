import type { Message } from '@relay/shared/domain';
import type { SyncRetry } from '../../model/sync-retry';
import type { Clock } from '../../ports/clock';
import type { Logger } from '../../ports/logger';
import type { MessageRepository } from '../../ports/message-repository';
import type { Repositories } from '../../ports/repositories';
import type { SyncRetryRepository } from '../../ports/sync-retry-repository';
import type { UnitOfWork } from '../../ports/unit-of-work';
import type { CalendarPartsSink } from './calendar-parts-sink';
import type { MailboxPass } from './mailbox-pass';
import type { MessageFetchSteps } from './message-fetch-steps';
import { fetchedUid, type RemoteMessageSource } from './remote-message-source';
import { RETRY_WARN_AFTER, retryDue } from './retry-schedule';
import { readCalendarParts } from './summary-effects';
import type { SyncContext } from './sync-context';

export interface RetryPassDeps {
  readonly steps: MessageFetchSteps;
  readonly syncRetries: SyncRetryRepository;
  readonly messages: MessageRepository;
  readonly unitOfWork: UnitOfWork;
  readonly calendarParts: CalendarPartsSink;
  readonly source: RemoteMessageSource;
  readonly clock: Clock;
  readonly logger: Logger;
}

interface InviteClaim {
  readonly message: Message | null;
  readonly parts: readonly string[];
  readonly at: string;
  readonly holdCalendar: boolean;
}

export class RetryPass {
  constructor(private readonly deps: RetryPassDeps) {}

  async run(context: SyncContext, pass: MailboxPass, holdCalendar: boolean): Promise<void> {
    const { syncRetries } = this.deps;
    const listed = await syncRetries.list(pass.mailbox.id, pass.status.uidValidity);
    const due = listed.filter((entry) => retryDue(entry.passes + 1));
    const messages = due.filter((entry) => entry.kind === 'message');
    if (messages.length > 0) {
      await this.retryMessages(context, pass, messages, holdCalendar);
    }
    const untouched: SyncRetry[] = [];
    for (const entry of due.filter((candidate) => candidate.kind === 'calendar')) {
      if (!(await this.retryCalendar(context, pass, entry, holdCalendar))) {
        untouched.push(entry);
      }
    }
    await this.deps.unitOfWork.run(async (repositories) => {
      await repositories.syncRetries.countPass(pass.mailbox.id);
      for (const entry of untouched) {
        await repositories.syncRetries.record(entry);
      }
    });
  }

  private async retryMessages(
    context: SyncContext,
    pass: MailboxPass,
    entries: readonly SyncRetry[],
    holdCalendar: boolean,
  ): Promise<void> {
    const { mailbox, status } = pass;
    const byUid = new Map(entries.map((entry) => [entry.uid, entry]));
    const seen = new Set<number>();
    const items = this.deps.source.uids(context.provider, mailbox.path, status.uidValidity, [
      ...byUid.keys(),
    ]);
    for await (const item of items) {
      const entry = byUid.get(fetchedUid(item));
      if (entry === undefined) {
        continue;
      }
      seen.add(entry.uid);
      if (item.kind === 'failed') {
        await this.failedAgain(entry, item.reason);
        continue;
      }
      await this.deps.steps.ingestItem(context, pass, item, {
        publish: true,
        live: true,
        holdCalendar,
      });
      await this.deps.syncRetries.remove(mailbox.id, 'message', [entry.uid]);
    }
    const gone = entries.filter((entry) => !seen.has(entry.uid)).map((entry) => entry.uid);
    if (gone.length > 0) {
      await this.deps.syncRetries.remove(mailbox.id, 'message', gone);
    }
  }

  private async retryCalendar(
    context: SyncContext,
    pass: MailboxPass,
    entry: SyncRetry,
    holdCalendar: boolean,
  ): Promise<boolean> {
    const { deps } = this;
    const read = await readCalendarParts(
      (uid) => context.provider.fetchCalendarParts(pass.mailbox.path, uid),
      entry.uid,
    );
    if ('failure' in read) {
      await this.failedAgain(entry, read.failure);
      return true;
    }
    const message =
      entry.messageId === null
        ? null
        : await deps.messages.findById(context.userId, entry.messageId);
    const parts = read.parts ?? [];
    if (message !== null && parts.length > 0 && !(await this.sameValidity(context, pass, entry))) {
      return false;
    }
    const at = deps.clock.now().toISOString();
    await deps.unitOfWork.run(async (repositories) => {
      await this.claimInvite(repositories, context, pass, { message, parts, at, holdCalendar });
      await repositories.syncRetries.remove(pass.mailbox.id, 'calendar', [entry.uid]);
    });
    return true;
  }

  private async claimInvite(
    repositories: Repositories,
    context: SyncContext,
    pass: MailboxPass,
    claim: InviteClaim,
  ): Promise<void> {
    const { message, parts } = claim;
    if (message === null || parts.length === 0) {
      return;
    }
    if (!(await repositories.messages.claimInviteGate(message.id, claim.at))) {
      return;
    }
    await this.deps.calendarParts.queue(repositories.pendingWork, {
      account: context.account,
      mailboxRole: pass.role,
      messageId: message.id,
      threadId: message.threadId,
      parts,
      publish: true,
      hold: claim.holdCalendar,
    });
  }

  private sameValidity(
    context: SyncContext,
    pass: MailboxPass,
    entry: SyncRetry,
  ): Promise<boolean> {
    return context.provider.status(pass.mailbox.path).then(
      (status) => status.uidValidity === entry.uidValidity,
      () => false,
    );
  }

  private async failedAgain(entry: SyncRetry, reason: string): Promise<void> {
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
    await this.deps.syncRetries.record({
      ...entry,
      retries,
      reason,
      updatedAt: this.deps.clock.now().toISOString(),
    });
  }
}
