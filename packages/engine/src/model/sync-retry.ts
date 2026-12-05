import type { AccountId, MailboxId, MessageId } from '@relay/shared/domain';

export type SyncRetryKind = 'message' | 'calendar';

export interface SyncRetry {
  readonly accountId: AccountId;
  readonly mailboxId: MailboxId;
  readonly kind: SyncRetryKind;
  readonly uidValidity: number;
  readonly uid: number;
  readonly messageId: MessageId | null;
  readonly retries: number;
  readonly passes: number;
  readonly reason: string;
  readonly updatedAt: string;
}
