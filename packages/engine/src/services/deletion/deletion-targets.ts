import type {
  Mailbox,
  MailboxId,
  Message,
  MessageId,
  MessagePlacement,
} from '@relay/shared/domain';
import type { MailboxSyncState } from '../../model/sync-state';
import type { DeletionScope } from './deletion-scope';

export interface DeletionTarget {
  readonly uid: number;
  readonly messageId: string | null;
  readonly emailId: string | null;
  readonly localIds: readonly MessageId[];
}

export interface DeletionBatch {
  readonly mailbox: Mailbox;
  readonly uidValidity: number;
  readonly targets: readonly DeletionTarget[];
}

export interface DeletionPlan {
  readonly batches: readonly DeletionBatch[];
  readonly skipped: readonly MessageId[];
}

const HELD_ROLES = new Set(['trash', 'spam']);

const hasIdentity = (message: Message, gmail: boolean): boolean =>
  gmail ? message.emailId !== null : message.messageIdHeader !== null;

interface Grouped {
  readonly mailbox: Mailbox;
  readonly uidValidity: number;
  readonly targets: Map<number, DeletionTarget>;
}

const addTarget = (
  group: Grouped,
  message: Message,
  placement: MessagePlacement,
  gmail: boolean,
): void => {
  const known = group.targets.get(placement.uid);
  group.targets.set(placement.uid, {
    uid: placement.uid,
    messageId: message.messageIdHeader,
    emailId: gmail ? message.emailId : null,
    localIds: [...(known?.localIds ?? []), message.id],
  });
};

export const planDeletion = (
  scope: DeletionScope,
  syncStates: ReadonlyMap<MailboxId, MailboxSyncState>,
): DeletionPlan => {
  const held = new Map(
    scope.mailboxes
      .filter((mailbox) => HELD_ROLES.has(mailbox.role))
      .map((mailbox) => [mailbox.id, mailbox]),
  );
  const groups = new Map<MailboxId, Grouped>();
  const skipped = new Set<MessageId>();
  for (const message of scope.messages) {
    if (!message.placements.some((placement) => held.has(placement.mailboxId))) {
      skipped.add(message.id);
    }
    for (const placement of message.placements) {
      const mailbox = held.get(placement.mailboxId);
      if (mailbox === undefined) {
        continue;
      }
      const state = syncStates.get(mailbox.id);
      if (state === undefined || !hasIdentity(message, scope.gmail)) {
        skipped.add(message.id);
        continue;
      }
      const group = groups.get(mailbox.id) ?? {
        mailbox,
        uidValidity: state.uidValidity,
        targets: new Map<number, DeletionTarget>(),
      };
      groups.set(mailbox.id, group);
      addTarget(group, message, placement, scope.gmail);
    }
  }
  const batches = [...groups.values()].map((group) => ({
    mailbox: group.mailbox,
    uidValidity: group.uidValidity,
    targets: [...group.targets.values()],
  }));
  return { batches, skipped: [...skipped] };
};
