import type { MailboxId } from '@relay/shared/domain';
import type { SyncRetryRepository } from '../../ports/sync-retry-repository';
import { completedSyncState } from './completed-sync-state';
import type { MailboxPass } from './mailbox-pass';
import { retryDue } from './retry-schedule';
import type { SyncOptions } from './sync-options';

export interface RetryCandidates {
  readonly due: ReadonlySet<MailboxId>;
  readonly waiting: readonly MailboxId[];
}

export interface RetryScheduleDeps {
  readonly syncRetries: SyncRetryRepository;
  readonly options: SyncOptions;
}

const NONE: RetryCandidates = { due: new Set(), waiting: [] };

export class RetryScheduleCandidates {
  constructor(private readonly deps: RetryScheduleDeps) {}

  async of(passes: readonly MailboxPass[]): Promise<RetryCandidates> {
    if (this.deps.options.sourceLimit === null) {
      return NONE;
    }
    const due = new Set<MailboxId>();
    const waiting: MailboxId[] = [];
    for (const pass of passes.filter((candidate) => completedSyncState(candidate.state) !== null)) {
      const entries = await this.deps.syncRetries.list(pass.mailbox.id, pass.status.uidValidity);
      if (entries.some((entry) => retryDue(entry.passes + 1))) {
        due.add(pass.mailbox.id);
        continue;
      }
      if (entries.length > 0) {
        waiting.push(pass.mailbox.id);
      }
    }
    return { due, waiting };
  }

  async countWaiting(candidates: RetryCandidates, visited: ReadonlySet<MailboxId>): Promise<void> {
    for (const mailboxId of candidates.waiting.filter((id) => !visited.has(id))) {
      await this.deps.syncRetries.countPass(mailboxId);
    }
  }
}
