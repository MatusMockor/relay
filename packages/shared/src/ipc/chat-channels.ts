import { z } from 'zod';
import { OkResponseSchema } from '../api/common';
import {
  ChatAttentionItemSchema,
  ChatConnectionIdInputSchema,
  ChatConnectionRefInputSchema,
  ChatConnectionSchema,
  ChatConversationSchema,
  ChatCustomEmojiSchema,
  ChatEventSchema,
  ChatFileContentSchema,
  ChatMemberSchema,
  ChatMessagePageSchema,
  ChatMessageRefInputSchema,
  ChatMessagesAroundInputSchema,
  ChatMessagesAroundSchema,
  ChatMessageSchema,
  ChatPermalinkSchema,
  ChatSearchAnswerSchema,
  ChatThreadInputSchema,
  ConnectChatInputSchema,
  EditChatMessageInputSchema,
  ListChatMessagesInputSchema,
  MarkChatReadInputSchema,
  MarkChatThreadReadInputSchema,
  ReactToChatMessageInputSchema,
  ReadChatFileInputSchema,
  SearchChatInputSchema,
  SendChatMessageInputSchema,
  SendChatMessageResultSchema,
  SetChatConversationVisibleInputSchema,
  UpdateChatConnectionInputSchema,
} from '../domain/chat';
import { invokeChannel, streamChannel } from './define';

export const chatInvokeChannels = {
  'local.chat.connections.list': invokeChannel(z.undefined(), z.array(ChatConnectionSchema)),
  'local.chat.connections.connect': invokeChannel(ConnectChatInputSchema, ChatConnectionSchema),
  'local.chat.connections.disconnect': invokeChannel(ChatConnectionIdInputSchema, OkResponseSchema),
  'local.chat.connections.update': invokeChannel(
    UpdateChatConnectionInputSchema,
    ChatConnectionSchema,
  ),
  'local.chat.conversations.list': invokeChannel(z.undefined(), z.array(ChatConversationSchema)),
  'local.chat.conversations.setVisible': invokeChannel(
    SetChatConversationVisibleInputSchema,
    ChatConversationSchema,
  ),
  'local.chat.messages.list': invokeChannel(ListChatMessagesInputSchema, ChatMessagePageSchema),
  'local.chat.messages.around': invokeChannel(
    ChatMessagesAroundInputSchema,
    ChatMessagesAroundSchema,
  ),
  'local.chat.messages.attention': invokeChannel(z.undefined(), z.array(ChatAttentionItemSchema)),
  'local.chat.messages.thread': invokeChannel(ChatThreadInputSchema, z.array(ChatMessageSchema)),
  'local.chat.messages.send': invokeChannel(
    SendChatMessageInputSchema,
    SendChatMessageResultSchema,
  ),
  'local.chat.messages.edit': invokeChannel(EditChatMessageInputSchema, ChatMessageSchema),
  'local.chat.messages.remove': invokeChannel(ChatMessageRefInputSchema, OkResponseSchema),
  'local.chat.messages.react': invokeChannel(ReactToChatMessageInputSchema, ChatMessageSchema),
  'local.chat.messages.markRead': invokeChannel(MarkChatReadInputSchema, OkResponseSchema),
  'local.chat.messages.markThreadRead': invokeChannel(
    MarkChatThreadReadInputSchema,
    OkResponseSchema,
  ),
  'local.chat.messages.permalink': invokeChannel(ChatMessageRefInputSchema, ChatPermalinkSchema),
  'local.chat.messages.search': invokeChannel(SearchChatInputSchema, ChatSearchAnswerSchema),
  'local.chat.members.list': invokeChannel(ChatConnectionRefInputSchema, z.array(ChatMemberSchema)),
  'local.chat.emoji.list': invokeChannel(
    ChatConnectionRefInputSchema,
    z.array(ChatCustomEmojiSchema),
  ),
  'local.chat.files.read': invokeChannel(ReadChatFileInputSchema, ChatFileContentSchema),
};

export const chatStreamChannels = {
  'local.chat.events': streamChannel(z.undefined(), ChatEventSchema),
};
