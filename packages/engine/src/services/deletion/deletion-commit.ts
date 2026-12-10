import type { AccountId, Mailbox, MailboxId, MessageId, ThreadId } from '@relay/shared/domain';
import type { UnitOfWork } from '../../ports/unit-of-work';
import { forgetMoveOrigins, type MoveOriginKind } from '../shared/move-origins';
import type { SyncJournal } from '../sync/sync-journal';

const ORIGIN_KINDS: readonly MoveOriginKind[] = ['trash-origin', 'spam-origin', 'move-origin'];

export interface RemovedPlacements {
  readonly mailboxId: MailboxId;
  readonly role: Mailbox['role'];
  readonly uids: readonly number[];
}

export class DeletionCommit {
  constructor(
    private readonly unitOfWork: UnitOfWork,
    private readonly journal: SyncJournal,
    private readonly accountId: AccountId,
  ) {}

  remove(groups: readonly RemovedPlacements[], messageIds: readonly MessageId[]) {
    return this.unitOfWork.run(async (repositories): Promise<ThreadId[]> => {
      const touched: ThreadId[] = [];
      for (const group of groups) {
        if (group.uids.length === 0) {
          continue;
        }
        const threadIds = await repositories.messages.deleteByUids(group.mailboxId, group.uids);
        await this.journal.expunged(repositories.pendingWork, threadIds, group.role);
        touched.push(...threadIds);
      }
      for (const kind of ORIGIN_KINDS) {
        await forgetMoveOrigins(repositories.pendingWork, this.accountId, kind, messageIds);
      }
      return touched;
    });
  }
}
