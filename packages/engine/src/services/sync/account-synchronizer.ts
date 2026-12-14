import type {
  AccountId,
  MailAccount,
  Mailbox,
  MailboxId,
  MailboxRole,
  UserId,
} from '@relay/shared/domain';
import { ConnectionInterruptedError } from '../../errors';
import type { PendingWork } from '../../model/pending-work';
import type { Clock } from '../../ports/clock';
import type { ProviderOpReplayer } from '../actions/provider-op-replayer';
import type { Logger } from '../../ports/logger';
import type { SplitRepository } from '../../ports/split-repository';
import type { SplitSnapshotGuard } from '../splits/split-snapshot-guard';
import { errorMessage, type MailProviderSessions } from '../shared/mail-provider-sessions';
import type { ArrivalNotifier } from './arrival-notifier';
import type { CalendarHold } from './calendar-hold';
import type { ChangeFlusher } from './change-flusher';
import { completedSyncState } from './completed-sync-state';
import type { DeferredStatusProbe } from './deferred-status-probe';
import type { InitialSync } from './initial-sync';
import type { LabelRescan, LabelRescans } from './label-rescans';
import type { MailboxEvents } from './mailbox-events';
import { countsChanged, unchangedSince } from './mailbox-pass';
import type { MailboxRefresher } from './mailbox-refresher';
import { selectMailboxes } from './mailbox-selection';
import type { MailboxPass, MailboxSynchronizer } from './mailbox-synchronizer';
import type { ReconcileScans } from './reconcile-scans';
import type { RetryScheduleCandidates } from './retry-schedule-candidates';
import type { SyncBackfill } from './sync-backfill';
import type { InboxArrival } from './sync-arrivals';
import type { SyncContext, SyncStats } from './sync-context';
import type { SyncOptions } from './sync-options';
import type { SyncReporter } from './sync-reporter';
import { SyncJournal } from './sync-journal';
import { skipOnUidValidityChange } from './uid-validity-guard';

export interface SyncReport {
  readonly accountId: AccountId;
  readonly ok: boolean;
  readonly error: string | null;
  readonly newMessages: number;
  readonly updatedThreads: number;
}

export interface AccountSynchronizerDeps {
  readonly splits: SplitRepository;
  readonly splitGuard: SplitSnapshotGuard;
  readonly sessions: MailProviderSessions;
  readonly refresher: MailboxRefresher;
  readonly deferredStatuses: DeferredStatusProbe;
  readonly rescans: LabelRescans;
  readonly mailboxEvents: MailboxEvents;
  readonly mailboxSync: MailboxSynchronizer;
  readonly scans: ReconcileScans;
  readonly initialSync: InitialSync;
  readonly calendarHold: CalendarHold;
  readonly retries: RetryScheduleCandidates;
  readonly flusher: ChangeFlusher;
  readonly backfill: SyncBackfill;
  readonly replayer: ProviderOpReplayer;
  readonly reporter: SyncReporter;
  readonly notifier: ArrivalNotifier;
  readonly clock: Clock;
  readonly logger: Logger;
  readonly options: SyncOptions;
}

type SelectedMailbox = readonly [Mailbox, MailboxRole];
type PendingRescans = ReadonlyMap<MailboxId, LabelRescan>;

interface SyncRound {
  readonly passes: readonly MailboxPass[];
  readonly fetched: readonly MailboxPass[];
  readonly skipped: boolean;
}

const inboxPart = (
  selected: readonly SelectedMailbox[],
  inbox: boolean,
): readonly SelectedMailbox[] => selected.filter(([, role]) => (role === 'inbox') === inbox);

export class AccountSynchronizer {
  constructor(private readonly deps: AccountSynchronizerDeps) {}

  async run(userId: UserId, account: MailAccount, generation: number): Promise<SyncReport> {
    const stats: SyncStats = { newMessages: 0, updatedThreads: 0 };
    if (!this.deps.sessions.current(generation)) {
      return { accountId: account.id, ok: false, error: 'Sync was interrupted', ...stats };
    }
    const arrivals: InboxArrival[] = [];
    const arrivalWork: PendingWork<'message-effects'>[] = [];
    const startedAt = this.deps.clock.now().toISOString();
    const { reporter } = this.deps;
    await reporter.status(userId, account.id, 'syncing', {
      error: null,
      lastSyncedAt: account.lastSyncedAt,
    });
    await reporter.progress(userId, account.id, {
      mailboxId: null,
      phase: 'connecting',
      processed: 0,
      total: null,
    });
    try {
      await this.deps.sessions.interruptible(account, generation, (provider) =>
        this.syncMailboxes({
          userId,
          account,
          provider,
          splits: [],
          mailboxRoles: new Map(),
          journal: new SyncJournal(account.id, this.deps.clock),
          stats,
          arrivals,
          arrivalWork,
        }),
      );
    } catch (error) {
      const message = errorMessage(error);
      if (error instanceof ConnectionInterruptedError) {
        await this.interrupted(userId, account);
        return { accountId: account.id, ok: false, error: message, ...stats };
      }
      this.deps.logger.error('Account sync failed', { accountId: account.id, error: message });
      await reporter.status(userId, account.id, 'error', {
        error: message,
        lastSyncedAt: account.lastSyncedAt,
      });
      return { accountId: account.id, ok: false, error: message, ...stats };
    }
    await this.deps.replayer.expireKeywordPurges(account.id, startedAt);
    const syncedAt = this.deps.clock.now().toISOString();
    await reporter.status(userId, account.id, 'connected', { error: null, lastSyncedAt: syncedAt });
    await reporter.progress(userId, account.id, {
      mailboxId: null,
      phase: 'idle',
      processed: stats.newMessages,
      total: null,
    });
    await this.deps.notifier.notify({ userId, account, startedAt, arrivals }, arrivalWork);
    return { accountId: account.id, ok: true, error: null, ...stats };
  }

  private async interrupted(userId: UserId, account: MailAccount): Promise<void> {
    this.deps.logger.info('Account sync interrupted', { accountId: account.id });
    await this.deps.reporter.status(
      userId,
      account.id,
      account.status === 'syncing' ? 'connected' : account.status,
      { error: account.lastError, lastSyncedAt: account.lastSyncedAt },
    );
    await this.deps.reporter.progress(userId, account.id, {
      mailboxId: null,
      phase: 'idle',
      processed: 0,
      total: null,
    });
  }

  private async syncMailboxes(base: SyncContext): Promise<void> {
    const splits = await this.deps.splits.listForAccount(base.userId, base.account.id);
    const context: SyncContext = { ...base, splits };
    await this.deps.splitGuard.around(context.userId, context.account.id, splits, () =>
      this.syncSelected(context),
    );
  }

  private async syncSelected(context: SyncContext): Promise<void> {
    const mailboxes = await this.deps.refresher.refresh(context);
    await this.deps.replayer.replayPending(context.account, context.provider);
    await this.deps.flusher.flush(context);
    const selected = selectMailboxes(mailboxes, this.deps.options);
    await this.deps.reporter.progress(context.userId, context.account.id, {
      mailboxId: null,
      phase: 'mailboxes',
      processed: selected.length,
      total: mailboxes.length,
    });
    const rescans = await this.deps.rescans.pending(context.account.id);
    const others = inboxPart(selected, false);
    const inbox = await this.round(context, inboxPart(selected, true), rescans, (opened) =>
      this.deps.calendarHold.holds(
        context,
        opened,
        others.map(([mailbox]) => mailbox),
      ),
    );
    const rest = await this.round(context, others, rescans, (opened) =>
      this.deps.calendarHold.holds(context, [...inbox.passes, ...opened]),
    );
    const passes = [...inbox.passes, ...rest.passes];
    if (passes.some(countsChanged)) {
      await this.deps.mailboxEvents.mailboxesChanged(context);
    }
    await this.deps.initialSync.run(context, {
      passes,
      skipped: inbox.skipped || rest.skipped,
    });
    const fetched = [...inbox.fetched, ...rest.fetched];
    for (const pass of fetched) {
      const rescan = rescans.get(pass.mailbox.id);
      await this.deps.mailboxSync.reconcile(context, pass, rescan !== undefined);
      if (rescan !== undefined) {
        await this.deps.rescans.done(rescan);
      }
    }
    const opened = new Set(passes.map((pass) => pass.mailbox.id));
    await this.deps.deferredStatuses.settle(context, mailboxes, opened);
    await this.deps.backfill.run(context, mailboxes);
    await this.deps.flusher.flush(context);
    await this.deps.replayer.replayPending(context.account, context.provider);
  }

  private async round(
    context: SyncContext,
    selected: readonly SelectedMailbox[],
    rescans: PendingRescans,
    holdCalendar: (opened: readonly MailboxPass[]) => Promise<boolean>,
  ): Promise<SyncRound> {
    const passes: MailboxPass[] = [];
    for (const [mailbox, role] of selected) {
      passes.push(await this.deps.mailboxSync.open(context, mailbox, role));
    }
    const retries = await this.deps.retries.of(passes);
    const incremental = passes.filter(
      (pass) =>
        completedSyncState(pass.state) !== null &&
        (rescans.has(pass.mailbox.id) ||
          retries.due.has(pass.mailbox.id) ||
          !unchangedSince(pass) ||
          this.deps.scans.fullExpungeDiffDue(pass.mailbox.id)),
    );
    await this.deps.retries.countWaiting(
      retries,
      new Set(incremental.map((pass) => pass.mailbox.id)),
    );
    const fetched = await this.fetchIncremental(context, incremental, {
      holdCalendar: await holdCalendar(passes),
    });
    return { passes, fetched, skipped: fetched.length < incremental.length };
  }

  private async fetchIncremental(
    context: SyncContext,
    passes: readonly MailboxPass[],
    mode: { readonly holdCalendar: boolean },
  ): Promise<MailboxPass[]> {
    const fetched: MailboxPass[] = [];
    for (const pass of passes) {
      const done = await skipOnUidValidityChange(this.deps.logger, context, pass.mailbox, () =>
        this.deps.mailboxSync.fetch(context, pass, mode.holdCalendar).then(() => pass),
      );
      if (done !== null) {
        fetched.push(done);
      }
    }
    return fetched;
  }
}
