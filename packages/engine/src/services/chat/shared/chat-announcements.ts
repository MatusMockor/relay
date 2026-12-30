import type {
  ChangedChatMessage,
  ChatChangeKind,
  ChatConversationId,
  ChatTs,
} from '@relay/shared/domain';
import type { ChatMessageRecord } from '../../../model/chat';
import type { ChatEventPublisher } from '../../../ports/chat';
import { isInChannel, isThreadReply, type ThreadedMessage } from './chat-threading';

export interface AnnouncedMessage extends ThreadedMessage {
  readonly replyCount: number;
}

export interface UnstoredChange {
  readonly message: AnnouncedMessage;
  readonly kind: ChatChangeKind;
}

export interface ChatMessageChanges {
  readonly saved: readonly ChatMessageRecord[];
  readonly removed: readonly ChatMessageRecord[];
  readonly previous: readonly ChatMessageRecord[];
  readonly unstored: readonly UnstoredChange[];
  readonly unknownKind: ChatChangeKind;
}

interface ChangedView {
  readonly threadTs: ChatTs | null;
  readonly change: ChangedChatMessage;
}

const affectedViews = (message: AnnouncedMessage): (ChatTs | null)[] => {
  const channel = isInChannel(message) ? [null] : [];
  if (isThreadReply(message)) {
    return [...channel, message.threadTs];
  }
  return message.replyCount > 0 ? [...channel, message.ts] : channel;
};

export const rewriteKindOf = (
  message: ChatMessageRecord,
  previous: ChatMessageRecord,
): ChatChangeKind => (previous.text === message.text ? 'updated' : 'edited');

const viewsOf = (message: AnnouncedMessage, kind: ChatChangeKind): readonly ChangedView[] =>
  affectedViews(message).map((threadTs) => ({ threadTs, change: { ts: message.ts, kind } }));

export const announceMessages = async (
  events: ChatEventPublisher,
  conversationId: ChatConversationId,
  { saved, removed, previous, unstored, unknownKind }: ChatMessageChanges,
): Promise<void> => {
  const known = new Map(previous.map((message) => [message.id, message]));
  const kindOf = (message: ChatMessageRecord): ChatChangeKind => {
    const before = known.get(message.id);
    return before === undefined ? unknownKind : rewriteKindOf(message, before);
  };
  const views = [
    ...saved.flatMap((message) => viewsOf(message, kindOf(message))),
    ...removed.flatMap((message) => viewsOf(message, 'removed')),
    ...unstored.flatMap(({ message, kind }) => viewsOf(message, kind)),
  ];
  for (const threadTs of new Set(views.map((view) => view.threadTs))) {
    const changes = views.filter((view) => view.threadTs === threadTs).map(({ change }) => change);
    await events.publish({ type: 'messages.changed', conversationId, threadTs, changes });
  }
};
