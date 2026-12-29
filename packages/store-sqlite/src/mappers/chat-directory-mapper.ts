import type { ChatSyncState } from '@relay/engine';
import {
  ChatConversationIdSchema,
  type ChatCustomEmoji,
  ChatCustomEmojiSchema,
  type ChatMember,
  ChatMemberSchema,
  ChatTsSchema,
} from '@relay/shared/domain';
import type { ChatEmojiRow, ChatMemberRow, ChatSyncStateRow } from '../schema';

export const toChatMember = (row: ChatMemberRow): ChatMember => ChatMemberSchema.parse(row);

export const toChatMemberRow = (member: ChatMember): ChatMemberRow => ({
  connectionId: member.connectionId,
  id: member.id,
  displayName: member.displayName,
  avatarUrl: member.avatarUrl,
  isBot: member.isBot,
  isSelf: member.isSelf,
});

export const toChatEmoji = (row: ChatEmojiRow): ChatCustomEmoji => ChatCustomEmojiSchema.parse(row);

export const toChatSyncState = (row: ChatSyncStateRow): ChatSyncState => ({
  conversationId: ChatConversationIdSchema.parse(row.conversationId),
  newestTs: ChatTsSchema.nullable().parse(row.newestTs),
  oldestTs: ChatTsSchema.nullable().parse(row.oldestTs),
  historyComplete: row.historyComplete,
  syncedAt: row.syncedAt,
});

export const toChatSyncStateRow = (state: ChatSyncState): ChatSyncStateRow => ({
  conversationId: state.conversationId,
  newestTs: state.newestTs,
  oldestTs: state.oldestTs,
  historyComplete: state.historyComplete,
  syncedAt: state.syncedAt,
});
