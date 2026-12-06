import type { SyncStage } from '@relay/shared/realtime';
import type { LimitedFetch, RawMessage, RemoteMessageMeta } from '../../model/remote-mail';
import type { InitialSyncWindow } from '../../model/sync-state';
import type { Clock } from '../../ports/clock';
import type { Logger } from '../../ports/logger';
import type { Scheduler } from '../../ports/scheduler';
import type { SyncRetryRepository } from '../../ports/sync-retry-repository';
import type { SyncStateRepository } from '../../ports/sync-state-repository';
import type { ChangeFlusher } from './change-flusher';
import type { IngestOutcome, IngestTarget, MessageIngestor } from './message-ingestor';
import type { MailboxPass } from './mailbox-synchronizer';
import { PassFailures } from './pass-failures';
import type { SyncContext } from './sync-context';
import type { SyncReporter } from './sync-reporter';

export interface MessageFetchStepsDeps {
  readonly ingestor: MessageIngestor;
  readonly flusher: ChangeFlusher;
  readonly syncStates: SyncStateRepository;
  readonly syncRetries: SyncRetryRepository;
  readonly reporter: SyncReporter;
  readonly clock: Clock;
  readonly logger: Logger;
  readonly scheduler: Scheduler;
}

export interface IngestMode {
  readonly publish: boolean;
  readonly live: boolean;
  readonly holdCalendar: boolean;
}

export type FetchedItem = Exclude<LimitedFetch, { readonly kind: 'failed' }>;

export interface SyncMark {
  readonly lastUid: number;
  readonly highestModseq: string | null;
  readonly initialWindow: InitialSyncWindow | null;
}

const targetOf = (context: SyncContext, pass: MailboxPass, mode: IngestMode): IngestTarget => ({
  userId: context.userId,
  account: context.account,
  mailbox: pass.mailbox,
  splits: context.splits,
  journal: context.journal,
  publish: mode.publish,
  live: mode.live,
  holdCalendar: mode.holdCalendar,
  remote: {
    uidValidity: pass.status.uidValidity,
    calendarParts: (uid) =>
      context.provider.fetchCalendarParts(pass.mailbox.path, uid, {
        uidValidity: pass.status.uidValidity,
      }),
  },
});

export class MessageFetchSteps {
  constructor(private readonly deps: MessageFetchStepsDeps) {}

  async ingest(
    context: SyncContext,
    pass: MailboxPass,
    raw: RawMessage,
    mode: IngestMode,
  ): Promise<boolean> {
    const stored = await this.record(context, pass, raw, mode);
    await this.deps.scheduler.yield();
    return stored;
  }

  async ingestFetched(
    context: SyncContext,
    pass: MailboxPass,
    item: LimitedFetch,
    mode: IngestMode,
    failures: PassFailures,
  ): Promise<boolean> {
    if (item.kind === 'failed') {
      return failures.failed(item.uid, item.reason);
    }
    await this.ingestItem(context, pass, item, mode);
    await failures.success();
    return true;
  }

  async ingestItem(
    context: SyncContext,
    pass: MailboxPass,
    item: FetchedItem,
    mode: IngestMode,
  ): Promise<boolean> {
    if (item.kind === 'source') {
      return this.ingest(context, pass, item.message, mode);
    }
    const target = targetOf(context, pass, mode);
    const outcome = await this.deps.ingestor.ingestSummary(target, item.summary, 'live');
    const stored = this.count(context, pass, item.summary.uid, outcome);
    await this.deps.scheduler.yield();
    return stored;
  }

  failures(context: SyncContext, pass: MailboxPass): PassFailures {
    return new PassFailures((uid, reason) =>
      this.deps.syncRetries.record({
        accountId: context.account.id,
        mailboxId: pass.mailbox.id,
        kind: 'message',
        uidValidity: pass.status.uidValidity,
        uid,
        messageId: null,
        retries: 0,
        passes: 0,
        reason,
        updatedAt: this.deps.clock.now().toISOString(),
      }),
    );
  }

  private async record(
    context: SyncContext,
    pass: MailboxPass,
    raw: RawMessage,
    mode: IngestMode,
  ): Promise<boolean> {
    const outcome = await this.deps.ingestor.ingest(targetOf(context, pass, mode), raw);
    return this.count(context, pass, raw.uid, outcome);
  }

  private count(
    context: SyncContext,
    pass: MailboxPass,
    uid: number,
    outcome: IngestOutcome,
  ): boolean {
    if (outcome.kind === 'skipped') {
      this.deps.logger.warn('Skipping a message that could not be parsed', {
        accountId: context.account.id,
        mailboxId: pass.mailbox.id,
        uid,
        error: outcome.reason,
      });
      return false;
    }
    if (outcome.kind === 'created') {
      context.stats.newMessages += 1;
    }
    return true;
  }

  canAttachMeta(
    context: SyncContext,
    pass: MailboxPass,
    meta: RemoteMessageMeta,
    mode: IngestMode,
  ): Promise<boolean> {
    return this.deps.ingestor.canAttachMeta(targetOf(context, pass, mode), meta);
  }

  async tryAttachMeta(
    context: SyncContext,
    pass: MailboxPass,
    meta: RemoteMessageMeta,
    mode: IngestMode,
  ): Promise<boolean> {
    const outcome = await this.deps.ingestor.tryAttachMeta(targetOf(context, pass, mode), meta);
    return outcome !== null;
  }

  flush(context: SyncContext): Promise<void> {
    return this.deps.flusher.flush(context);
  }

  save(context: SyncContext, pass: MailboxPass, mark: SyncMark): Promise<void> {
    return this.deps.syncStates.save({
      accountId: context.account.id,
      mailboxId: pass.mailbox.id,
      uidValidity: pass.status.uidValidity,
      uidNext: null,
      messageCount: null,
      ...mark,
      syncedAt: this.deps.clock.now().toISOString(),
    });
  }

  async checkpoint(context: SyncContext, pass: MailboxPass, mark: SyncMark): Promise<void> {
    await this.flush(context);
    await this.save(context, pass, mark);
  }

  progress(
    context: SyncContext,
    pass: MailboxPass,
    processed: number,
    total: number,
  ): Promise<void> {
    return this.deps.reporter.progress(context.userId, context.account.id, {
      mailboxId: pass.mailbox.id,
      phase: 'messages',
      processed,
      total,
    });
  }

  stage(context: SyncContext, stage: SyncStage, processed: number, total: number): Promise<void> {
    return this.deps.reporter.progress(context.userId, context.account.id, {
      mailboxId: null,
      phase: 'messages',
      processed: Math.min(processed, total),
      total,
      stage,
    });
  }
}
