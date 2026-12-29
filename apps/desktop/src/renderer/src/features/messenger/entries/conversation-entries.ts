import { dayDiff } from '@relay/client';
import type { ChatMessage } from '@relay/shared';
import { dayLabel } from './day-label';
import { isAfterTs } from './message-ts';

export interface MessageEntry {
  readonly kind: 'message';
  readonly key: string;
  readonly message: ChatMessage;
  readonly grouped: boolean;
}

export type ConversationEntry =
  | { readonly kind: 'start'; readonly key: string }
  | { readonly kind: 'day'; readonly key: string; readonly label: string }
  | { readonly kind: 'unread'; readonly key: string }
  | MessageEntry;

export interface EntriesInput {
  readonly messages: readonly ChatMessage[];
  readonly unreadAfter: string | null;
  readonly complete: boolean;
  readonly now: Date;
}

const GROUP_WINDOW_MS = 5 * 60_000;
export const UNREAD_KEY = 'unread';
const START: ConversationEntry = { kind: 'start', key: 'start' };
const UNREAD: ConversationEntry = { kind: 'unread', key: UNREAD_KEY };

const isSameDay = (left: ChatMessage, right: ChatMessage): boolean =>
  dayDiff(new Date(left.sentAt), new Date(right.sentAt)) === 0;

const continues = (previous: ChatMessage, message: ChatMessage): boolean => {
  if (previous.isSystem || message.isSystem || message.alsoInChannel) {
    return false;
  }
  if (previous.authorId !== message.authorId || previous.authorName !== message.authorName) {
    return false;
  }
  return Date.parse(message.sentAt) - Date.parse(previous.sentAt) < GROUP_WINDOW_MS;
};

const firstUnreadIndex = (
  messages: readonly ChatMessage[],
  unreadAfter: string | null,
): number => {
  if (unreadAfter === null) {
    return -1;
  }
  return messages.findIndex((message) => !message.isOwn && isAfterTs(message.ts, unreadAfter));
};

const dayKeyOf = (message: ChatMessage): string =>
  `day:${new Date(message.sentAt).toDateString()}`;

export const conversationEntries = ({
  messages,
  unreadAfter,
  complete,
  now,
}: EntriesInput): readonly ConversationEntry[] => {
  const unreadIndex = firstUnreadIndex(messages, unreadAfter);
  const entries = messages.flatMap((message, index): ConversationEntry[] => {
    const previous = messages[index - 1];
    const newDay = previous === undefined || !isSameDay(previous, message);
    const unread = index === unreadIndex;
    const grouped = !newDay && !unread && continues(previous, message);
    return [
      ...(newDay
        ? [{ kind: 'day' as const, key: dayKeyOf(message), label: dayLabel(message.sentAt, now) }]
        : []),
      ...(unread ? [UNREAD] : []),
      { kind: 'message', key: message.id, message, grouped },
    ];
  });
  return complete ? [START, ...entries] : entries;
};
