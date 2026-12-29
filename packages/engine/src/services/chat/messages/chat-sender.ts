import type { SendChatMessageInput, SendChatMessageResult } from '@relay/shared/domain';
import { DeliveryUncertainError } from '../../../errors';
import type { ChatMessageRecord, RemoteChatMessage } from '../../../model/chat';
import type { ChatDeps } from '../../../ports/chat';
import { KeyedSerializer } from '../../shared/keyed-serializer';
import { toDeliveryError } from '../shared/chat-failures';
import type { ChatGateway } from '../shared/chat-gateway';
import type { ChatIngest } from '../shared/chat-ingest';
import type { ChatConversationContext, ChatLookup } from '../shared/chat-lookup';
import { NO_CHAT_MEMBERS } from '../shared/chat-member-directory';
import { toChatMessage, toChatMessageRecord } from '../shared/chat-message-mapper';
import type { ChatDeliveryCheck } from './chat-delivery-check';

export interface ChatSenderParts {
  readonly gateway: ChatGateway;
  readonly lookup: ChatLookup;
  readonly ingest: ChatIngest;
  readonly delivery: ChatDeliveryCheck;
}

export class ChatSender {
  private readonly serializer = new KeyedSerializer();

  constructor(
    private readonly deps: Pick<ChatDeps, 'logger'>,
    private readonly parts: ChatSenderParts,
  ) {}

  async send(input: SendChatMessageInput): Promise<SendChatMessageResult> {
    const context = await this.parts.lookup.writableConversation(input.conversationId);
    return this.serializer.run(input.conversationId, async () => {
      const delivered = await this.deliver(context, input);
      if (delivered === null) {
        return { status: 'uncertain' };
      }
      return { status: 'sent', message: toChatMessage(await this.store(context, delivered)) };
    });
  }

  private async deliver(
    context: ChatConversationContext,
    input: SendChatMessageInput,
  ): Promise<RemoteChatMessage | null> {
    const { externalId, connection } = context;
    const { threadTs, text } = input;
    const alsoInChannel = threadTs !== null && input.alsoInChannel;
    const baseline = await this.parts.delivery.baseline(input);
    try {
      return await this.parts.gateway.call(connection.id, (provider, access) =>
        provider
          .send(access, { externalId, threadTs, text, alsoInChannel })
          .catch((error: unknown) => {
            throw toDeliveryError(error);
          }),
      );
    } catch (error) {
      if (!(error instanceof DeliveryUncertainError)) {
        throw error;
      }
      return this.parts.delivery.find(context, input, baseline);
    }
  }

  private async store(
    { connection, conversation }: ChatConversationContext,
    message: RemoteChatMessage,
  ): Promise<ChatMessageRecord> {
    const fallback = toChatMessageRecord(connection, message, NO_CHAT_MEMBERS);
    try {
      const [record] = await this.parts.ingest.apply({
        connection,
        conversationId: conversation.id,
        messages: [message],
        source: 'live',
        announce: true,
      });
      return record ?? fallback;
    } catch (error) {
      this.deps.logger.error('Failed to store a delivered chat message', {
        conversationId: conversation.id,
        error,
      });
      return fallback;
    }
  }
}
