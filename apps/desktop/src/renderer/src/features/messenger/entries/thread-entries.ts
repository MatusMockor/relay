import type { ChatMessage, ChatTs } from '@relay/shared';
import { replyCountLabel } from '../message/reply-label';
import { type ConversationEntry, conversationEntries } from './conversation-entries';

export interface ThreadEntriesInput {
  readonly messages: readonly ChatMessage[];
  readonly threadTs: ChatTs;
  readonly now: Date;
}

const ungrouped = (entry: ConversationEntry): ConversationEntry =>
  entry.kind === 'message' ? { ...entry, grouped: false } : entry;

export const threadEntries = ({
  messages,
  threadTs,
  now,
}: ThreadEntriesInput): readonly ConversationEntry[] => {
  const entries = conversationEntries({ messages, unreadAfter: null, complete: false, now });
  const rootIndex = entries.findIndex(
    (entry) => entry.kind === 'message' && entry.message.ts === threadTs,
  );
  const [root, first, ...others] = entries.slice(Math.max(rootIndex, 0));
  if (rootIndex < 0 || root === undefined) {
    return entries;
  }
  if (first === undefined) {
    return [root];
  }
  return [
    root,
    { kind: 'replies', key: 'replies', label: replyCountLabel(messages.length - 1) },
    ungrouped(first),
    ...others,
  ];
};
