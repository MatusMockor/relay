import {
  type ChatConversationEntry,
  type ChatMessageBatch,
  type ChatMessageRecord,
  ValidationError,
} from '@relay/engine';
import {
  type ChatConnectionId,
  type ChatConversationId,
  type ChatCustomEmoji,
  chatMessageId,
  parseChatConversationId,
} from '@relay/shared/domain';

const belongsTo = (conversationId: ChatConversationId, message: ChatMessageRecord): boolean =>
  message.conversationId === conversationId &&
  message.id === chatMessageId(conversationId, message.ts);

export const assertBatchOwnership = (batch: ChatMessageBatch): void => {
  const foreignMessage = batch.messages.some(
    (message) => !belongsTo(batch.conversationId, message),
  );
  const foreignState =
    batch.syncState !== null && batch.syncState.conversationId !== batch.conversationId;
  if (foreignMessage || foreignState) {
    throw new ValidationError('The chat batch mixes several conversations');
  }
};

export const assertEntryOwnership = (
  connectionId: ChatConnectionId,
  entries: readonly ChatConversationEntry[],
): void => {
  const foreign = entries.some(
    (entry) =>
      entry.connectionId !== connectionId ||
      parseChatConversationId(entry.id).connectionId !== connectionId,
  );
  if (foreign) {
    throw new ValidationError('The conversation belongs to another chat connection');
  }
};

export const assertEmojiOwnership = (
  connectionId: ChatConnectionId,
  emoji: readonly ChatCustomEmoji[],
): void => {
  if (emoji.some((item) => item.connectionId !== connectionId)) {
    throw new ValidationError('The emoji belongs to another chat connection');
  }
};
