import { z } from 'zod';

export const ChatTsSchema = z.string().regex(/^\d{10}\.\d{6}$/);
export type ChatTs = z.infer<typeof ChatTsSchema>;

export const ChatExternalIdSchema = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
export type ChatExternalId = z.infer<typeof ChatExternalIdSchema>;

export const ChatConnectionIdSchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]{1,128}$/)
  .brand<'ChatConnectionId'>();
export type ChatConnectionId = z.infer<typeof ChatConnectionIdSchema>;

export const ChatConversationIdSchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]{1,128}:[A-Za-z0-9_-]{1,128}$/)
  .brand<'ChatConversationId'>();
export type ChatConversationId = z.infer<typeof ChatConversationIdSchema>;

export const ChatMessageIdSchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]{1,128}:[A-Za-z0-9_-]{1,128}:\d{10}\.\d{6}$/)
  .brand<'ChatMessageId'>();
export type ChatMessageId = z.infer<typeof ChatMessageIdSchema>;

export interface ChatConversationRef {
  readonly connectionId: ChatConnectionId;
  readonly externalId: ChatExternalId;
}

export interface ChatMessageRef extends ChatConversationRef {
  readonly conversationId: ChatConversationId;
  readonly ts: ChatTs;
}

export const slackConnectionId = (teamId: string, userId: string): ChatConnectionId =>
  ChatConnectionIdSchema.parse(`slack_${teamId}_${userId}`);

export const chatConversationId = (
  connectionId: ChatConnectionId,
  externalId: ChatExternalId,
): ChatConversationId => ChatConversationIdSchema.parse(`${connectionId}:${externalId}`);

export const chatMessageId = (conversationId: ChatConversationId, ts: ChatTs): ChatMessageId =>
  ChatMessageIdSchema.parse(`${conversationId}:${ts}`);

export const parseChatConversationId = (id: ChatConversationId): ChatConversationRef => {
  const separator = id.indexOf(':');
  return {
    connectionId: ChatConnectionIdSchema.parse(id.slice(0, separator)),
    externalId: ChatExternalIdSchema.parse(id.slice(separator + 1)),
  };
};

export const parseChatMessageId = (id: ChatMessageId): ChatMessageRef => {
  const separator = id.lastIndexOf(':');
  const conversationId = ChatConversationIdSchema.parse(id.slice(0, separator));
  return {
    ...parseChatConversationId(conversationId),
    conversationId,
    ts: ChatTsSchema.parse(id.slice(separator + 1)),
  };
};

export const compareChatTs = (left: ChatTs, right: ChatTs): number => {
  if (left === right) {
    return 0;
  }
  return left < right ? -1 : 1;
};
