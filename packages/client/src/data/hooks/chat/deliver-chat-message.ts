import {
  type ChatMessage,
  compareChatTs,
  type SendChatMessageInput,
  type SendChatMessageResult,
} from '@relay/shared';
import { findDeliveredChatMessage, isChatDeliveryUncertain } from '../../../rules/chat-delivery';
import type { ChatMessageReadClient, ChatMessageWriteClient } from '../../chat/ChatClient';
import type { KnownChatHistory } from './known-history';

type DeliveryClient = Pick<ChatMessageWriteClient, 'sendMessage'> &
  Pick<ChatMessageReadClient, 'listMessages' | 'getThread'>;

const HISTORY_SIZE = 50;
const UNCERTAIN: SendChatMessageResult = { status: 'uncertain' };

const history = async (
  client: DeliveryClient,
  { conversationId, threadTs }: SendChatMessageInput,
): Promise<readonly ChatMessage[]> => {
  if (threadTs !== null) {
    return client.getThread({ conversationId, threadTs });
  }
  const page = await client.listMessages({ conversationId, before: null, limit: HISTORY_SIZE });
  return page.messages;
};

const checkHistory = async (
  client: DeliveryClient,
  input: SendChatMessageInput,
  known: KnownChatHistory | null,
): Promise<SendChatMessageResult> => {
  if (known === null) {
    return UNCERTAIN;
  }
  const { newestTs } = known;
  const messages = await history(client, input);
  const added = messages.filter(({ ts }) => newestTs === null || compareChatTs(ts, newestTs) > 0);
  const message = findDeliveredChatMessage(added, input);
  return message === null ? UNCERTAIN : { status: 'sent', message };
};

export const deliverChatMessage = async (
  client: DeliveryClient,
  input: SendChatMessageInput,
  known: KnownChatHistory | null,
): Promise<SendChatMessageResult> => {
  try {
    return await client.sendMessage(input);
  } catch (error) {
    if (!isChatDeliveryUncertain(error)) {
      throw error;
    }
    return checkHistory(client, input, known).catch(() => UNCERTAIN);
  }
};
