import type { ChatConversationEntry } from '@relay/client';
import type { Draft, ScheduledSend, ThreadSummary } from '@relay/shared';
import { conversationKey } from '../../state/open-item';

export type MailItem =
  | { readonly kind: 'thread'; readonly key: string; readonly thread: ThreadSummary }
  | { readonly kind: 'draft'; readonly key: string; readonly draft: Draft }
  | {
      readonly kind: 'scheduled';
      readonly key: string;
      readonly scheduled: ScheduledSend;
      readonly draft: Draft | null;
    };

export type ConversationItem = ChatConversationEntry & {
  readonly kind: 'conversation';
  readonly key: string;
};

export type ListItem = MailItem | ConversationItem;

export const conversationItem = (entry: ChatConversationEntry): ConversationItem => ({
  ...entry,
  kind: 'conversation',
  key: conversationKey(entry.conversation.id),
});

export const threadItem = (thread: ThreadSummary): MailItem => ({
  kind: 'thread',
  key: thread.id,
  thread,
});

export const draftItems = (
  drafts: readonly Draft[],
  scheduled: readonly ScheduledSend[],
): MailItem[] => {
  const pending = new Set(scheduled.map((item) => item.draftId));
  return drafts
    .filter((draft) => !pending.has(draft.id))
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
    .map((draft) => ({ kind: 'draft', key: draft.id, draft }));
};

export const scheduledItems = (
  scheduled: readonly ScheduledSend[],
  drafts: readonly Draft[],
): MailItem[] =>
  [...scheduled]
    .sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt))
    .map((item) => ({
      kind: 'scheduled',
      key: item.id,
      scheduled: item,
      draft: drafts.find((draft) => draft.id === item.draftId) ?? null,
    }));

export const itemAccountId = (item: MailItem): string => {
  if (item.kind === 'thread') {
    return item.thread.accountId;
  }
  return item.kind === 'draft' ? item.draft.accountId : item.scheduled.accountId;
};
