import type { ChangedChatMessage, ChatConversationId, ChatTs } from '@relay/shared/domain';
import type { ChatMessageRecord } from '../../../model/chat';
import type { ChatEventPublisher } from '../../../ports/chat';
import { isInChannel, isThreadReply } from './chat-threading';

export interface ChatMessageChanges {
  readonly saved: readonly ChatMessageRecord[];
  readonly removed: readonly ChatMessageRecord[];
  readonly previous: readonly ChatMessageRecord[];
}

interface ChangedView {
  readonly threadTs: ChatTs | null;
  readonly change: ChangedChatMessage;
}

const affectedViews = (message: ChatMessageRecord): (ChatTs | null)[] => {
  const channel = isInChannel(message) ? [null] : [];
  if (isThreadReply(message)) {
    return [...channel, message.threadTs];
  }
  return message.replyCount > 0 ? [...channel, message.ts] : channel;
};

const kindOf = (
  message: ChatMessageRecord,
  previous: ChatMessageRecord | undefined,
): ChangedChatMessage['kind'] => {
  if (previous === undefined) {
    return 'added';
  }
  return previous.text === message.text ? 'updated' : 'edited';
};

const viewsOf = (
  message: ChatMessageRecord,
  kind: ChangedChatMessage['kind'],
): readonly ChangedView[] =>
  affectedViews(message).map((threadTs) => ({ threadTs, change: { ts: message.ts, kind } }));

export const announceMessages = async (
  events: ChatEventPublisher,
  conversationId: ChatConversationId,
  { saved, removed, previous }: ChatMessageChanges,
): Promise<void> => {
  const known = new Map(previous.map((message) => [message.id, message]));
  const views = [
    ...saved.flatMap((message) => viewsOf(message, kindOf(message, known.get(message.id)))),
    ...removed.flatMap((message) => viewsOf(message, 'removed')),
  ];
  for (const threadTs of new Set(views.map((view) => view.threadTs))) {
    const changes = views.filter((view) => view.threadTs === threadTs).map(({ change }) => change);
    await events.publish({ type: 'messages.changed', conversationId, threadTs, changes });
  }
};
