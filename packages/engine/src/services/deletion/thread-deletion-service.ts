import type {
  MailAccount,
  MailboxId,
  Message,
  ThreadDeletion,
  ThreadId,
  UserId,
} from '@relay/shared/domain';
import { ConflictError, NotFoundError } from '../../errors';
import type { MailboxSyncState } from '../../model/sync-state';
import type { Clock } from '../../ports/clock';
import type { MailProvider } from '../../ports/mail-provider';
import type { Repositories } from '../../ports/repositories';
import type { UnitOfWork } from '../../ports/unit-of-work';
import type { AccountWriteSerializer } from '../shared/account-write-guard';
import type { MailProviderSessions } from '../shared/mail-provider-sessions';
import type { ExclusiveAccountRuns } from '../sync/account-run-queue';
import { SyncJournal } from '../sync/sync-journal';
import { runDeletionBatches } from './deletion-batches';
import { DeletionCommit } from './deletion-commit';
import { UNVERIFIABLE } from './deletion-copy';
import { deletionFailure } from './deletion-failure';
import { DeletionOutcomes } from './deletion-outcomes';
import { type DeletionScope, loadDeletionScope, type ScopeRepositories } from './deletion-scope';
import { type DeletionPlan, planDeletion } from './deletion-targets';
import { confirmedPlacements, verifyGmailPermanence } from './gmail-permanence';

export interface DeletedThreadRefresher {
  refresh(userId: UserId, account: MailAccount, threadIds: readonly ThreadId[]): Promise<void>;
}

export interface ThreadDeletionDeps {
  readonly repositories: ScopeRepositories & Pick<Repositories, 'syncStates'>;
  readonly unitOfWork: UnitOfWork;
  readonly sessions: MailProviderSessions;
  readonly runs: ExclusiveAccountRuns;
  readonly guard: AccountWriteSerializer;
  readonly refresher: DeletedThreadRefresher;
  readonly clock: Clock;
}

const idsWith = (messages: readonly Message[], emailIds: ReadonlySet<string>) =>
  messages.filter((message) => emailIds.has(message.emailId ?? '')).map(({ id }) => id);

export class ThreadDeletionService {
  constructor(private readonly deps: ThreadDeletionDeps) {}

  async deleteForever(userId: UserId, threadId: ThreadId): Promise<ThreadDeletion> {
    const thread = await this.deps.repositories.threads.findById(userId, threadId);
    if (thread === null) {
      throw new NotFoundError('Thread', threadId);
    }
    const { accountId } = thread;
    return this.deps.runs.exclusive(accountId, () =>
      this.deps.guard.run(accountId, () => this.deleteLocked(userId, threadId)),
    );
  }

  private async deleteLocked(userId: UserId, threadId: ThreadId): Promise<ThreadDeletion> {
    const scope = await loadDeletionScope(this.deps.repositories, userId, threadId);
    const plan = planDeletion(scope, await this.syncStates(scope));
    if (plan.batches.length === 0) {
      throw new ConflictError(UNVERIFIABLE);
    }
    const outcomes = new DeletionOutcomes();
    outcomes.mark(plan.skipped, 'kept');
    const { account } = scope;
    const commit = new DeletionCommit(
      this.deps.unitOfWork,
      new SyncJournal(account.id, this.deps.clock),
      account.id,
    );
    await this.deps.sessions
      .with(account, (provider) => this.onServer(provider, scope, plan, commit, outcomes))
      .catch((error: unknown) => {
        outcomes.failure ??= error;
      })
      .finally(() =>
        this.deps.refresher
          .refresh(userId, account, outcomes.touchedThreads())
          .catch(() => undefined),
      );
    const ids = scope.messages.map(({ id }) => id);
    const deleted = outcomes.count(ids, 'deleted');
    if (deleted === 0) {
      throw deletionFailure(outcomes.failure);
    }
    return {
      threadId,
      deleted,
      kept: outcomes.count(ids, 'kept'),
      unknown: outcomes.count(ids, 'unknown'),
      thread: await this.deps.repositories.threads.findById(userId, threadId),
    };
  }

  private async onServer(
    provider: MailProvider,
    scope: DeletionScope,
    plan: DeletionPlan,
    commit: DeletionCommit,
    outcomes: DeletionOutcomes,
  ): Promise<void> {
    await runDeletionBatches(provider, scope.gmail ? null : commit, outcomes, plan.batches);
    if (!scope.gmail) {
      return;
    }
    const deleted = new Set<string>(outcomes.deletedIds());
    const emailIds = scope.messages.flatMap((message) =>
      deleted.has(message.id) && message.emailId !== null ? [message.emailId] : [],
    );
    const verdict = await verifyGmailPermanence(provider, scope.mailboxes, emailIds);
    outcomes.mark(idsWith(scope.messages, verdict.survivors), 'kept');
    outcomes.mark(idsWith(scope.messages, verdict.unknown), 'unknown');
    const placements = confirmedPlacements(scope.aliases, scope.mailboxes, verdict.confirmed);
    const committed = await commit
      .remove(placements, idsWith(scope.aliases, verdict.confirmed))
      .then(
        (threadIds) => {
          outcomes.touch(threadIds);
          return true;
        },
        (error: unknown) => {
          outcomes.failure ??= error;
          return false;
        },
      );
    const confirmed = idsWith(scope.messages, verdict.confirmed);
    if (committed) {
      outcomes.settle(confirmed, 'deleted');
      return;
    }
    outcomes.mark(confirmed, 'unknown');
  }

  private async syncStates(scope: DeletionScope): Promise<Map<MailboxId, MailboxSyncState>> {
    const states = await this.deps.repositories.syncStates.listByAccount(scope.account.id);
    return new Map(states.map((state) => [state.mailboxId, state]));
  }
}
