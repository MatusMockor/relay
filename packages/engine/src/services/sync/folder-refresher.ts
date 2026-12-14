import type { AccountId, MailAccount, MailboxRole, UserId } from '@relay/shared/domain';
import type { PendingWork } from '../../model/pending-work';
import type { Clock } from '../../ports/clock';
import type { Logger } from '../../ports/logger';
import type { SplitRepository } from '../../ports/split-repository';
import type { SplitSnapshotGuard } from '../splits/split-snapshot-guard';
import type { ProviderOpReplayer } from '../actions/provider-op-replayer';
import { errorMessage, type MailProviderSessions } from '../shared/mail-provider-sessions';
import type { SyncReport } from './account-synchronizer';
import type { ArrivalNotifier } from './arrival-notifier';
import type { CalendarHold } from './calendar-hold';
import type { ChangeFlusher } from './change-flusher';
import { completedSyncState } from './completed-sync-state';
import type { MailboxEvents } from './mailbox-events';
import { countsChanged, unchangedSince } from './mailbox-pass';
import type { MailboxRefresher } from './mailbox-refresher';
import { selectMailboxes } from './mailbox-selection';
import type { MailboxPass, MailboxSynchronizer } from './mailbox-synchronizer';
import type { InboxArrival } from './sync-arrivals';
import type { SyncContext, SyncStats } from './sync-context';
import { SyncJournal } from './sync-journal';
import type { SyncOptions } from './sync-options';
import type { SyncReporter } from './sync-reporter';
import { skipOnUidValidityChange } from './uid-validity-guard';

export interface FolderRefreshReport extends SyncReport {
  readonly deferred: boolean;
}

export interface FolderRefresherDeps {
  readonly splits: SplitRepository;
  readonly splitGuard: SplitSnapshotGuard;
  readonly sessions: MailProviderSessions;
  readonly refresher: MailboxRefresher;
  readonly replayer: ProviderOpReplayer;
  readonly flusher: ChangeFlusher;
  readonly mailboxSync: MailboxSynchronizer;
  readonly mailboxEvents: MailboxEvents;
  readonly calendarHold: CalendarHold;
  readonly notifier: ArrivalNotifier;
  readonly reporter: SyncReporter;
  readonly clock: Clock;
  readonly logger: Logger;
  readonly options: SyncOptions;
}

export const deferredRefresh = (accountId: AccountId): FolderRefreshReport => ({
  accountId,
  ok: true,
  error: null,
  deferred: true,
  newMessages: 0,
  updatedThreads: 0,
});

export class FolderRefresher {
  constructor(private readonly deps: FolderRefresherDeps) {}

  async run(
    userId: UserId,
    account: MailAccount,
    role: MailboxRole,
    generation: number,
  ): Promise<FolderRefreshReport> {
    const stats: SyncStats = { newMessages: 0, updatedThreads: 0 };
    const arrivals: InboxArrival[] = [];
    const arrivalWork: PendingWork<'message-effects'>[] = [];
    const startedAt = this.deps.clock.now().toISOString();
    try {
      const refreshed = await this.deps.sessions.interruptible(account, generation, (provider) =>
        this.refresh(
          {
            userId,
            account,
            provider,
            splits: [],
            mailboxRoles: new Map(),
            journal: new SyncJournal(account.id, this.deps.clock),
            stats,
            arrivals,
            arrivalWork,
          },
          role,
        ),
      );
      await this.deps.notifier.notify({ userId, account, startedAt, arrivals }, arrivalWork);
      return { accountId: account.id, ok: true, error: null, deferred: !refreshed, ...stats };
    } catch (error) {
      const message = errorMessage(error);
      this.deps.logger.warn('Folder refresh failed', { accountId: account.id, error: message });
      return { accountId: account.id, ok: false, error: message, deferred: false, ...stats };
    } finally {
      await this.idle(userId, account.id);
    }
  }

  private async refresh(base: SyncContext, role: MailboxRole): Promise<boolean> {
    const splits = await this.deps.splits.listForAccount(base.userId, base.account.id);
    const context: SyncContext = { ...base, splits };
    return this.deps.splitGuard.around(context.userId, context.account.id, splits, () =>
      this.refreshRole(context, role),
    );
  }

  private async refreshRole(context: SyncContext, role: MailboxRole): Promise<boolean> {
    const mailboxes = await this.deps.refresher.refresh(context);
    await this.deps.replayer.replayPending(context.account, context.provider);
    await this.deps.flusher.flush(context);
    const selected = selectMailboxes(mailboxes, this.deps.options);
    const passes: MailboxPass[] = [];
    for (const [mailbox, selectedRole] of selected.filter(([, other]) => other === role)) {
      passes.push(await this.deps.mailboxSync.open(context, mailbox, selectedRole));
    }
    if (passes.length === 0 || passes.some((pass) => completedSyncState(pass.state) === null)) {
      return false;
    }
    if (passes.some(countsChanged)) {
      await this.deps.mailboxEvents.mailboxesChanged(context);
    }
    const unopened = selected.filter(([, other]) => other !== role).map(([mailbox]) => mailbox);
    const holdCalendar = await this.deps.calendarHold.holds(context, passes, unopened);
    let complete = true;
    for (const pass of passes.filter((candidate) => !unchangedSince(candidate))) {
      complete = (await this.fetch(context, pass, holdCalendar)) && complete;
    }
    await this.deps.flusher.flush(context);
    await this.deps.replayer.replayPending(context.account, context.provider);
    return complete;
  }

  private async fetch(
    context: SyncContext,
    pass: MailboxPass,
    holdCalendar: boolean,
  ): Promise<boolean> {
    const fetched = await skipOnUidValidityChange(
      this.deps.logger,
      context,
      pass.mailbox,
      async () => {
        await this.deps.mailboxSync.fetch(context, pass, holdCalendar);
        await this.deps.mailboxSync.reconcile(context, pass, false);
        return context.provider.status(pass.mailbox.path);
      },
    );
    return fetched?.uidValidity === pass.status.uidValidity;
  }

  private async idle(userId: UserId, accountId: AccountId): Promise<void> {
    await this.deps.reporter
      .progress(userId, accountId, { mailboxId: null, phase: 'idle', processed: 0, total: null })
      .catch(() => undefined);
  }
}
