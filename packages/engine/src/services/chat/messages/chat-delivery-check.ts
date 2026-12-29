import {
  type ChatTs,
  compareChatTs,
  type SendChatMessageInput,
  splitChatOutgoingText,
} from '@relay/shared/domain';
import type { RemoteChatMessage } from '../../../model/chat';
import type { ChatDeps } from '../../../ports/chat';
import { answerWithin } from '../shared/chat-deadline';
import type { ChatGateway } from '../shared/chat-gateway';
import type { ChatConversationContext } from '../shared/chat-lookup';
import type { ChatMemberDirectory, ChatMembersById } from '../shared/chat-member-directory';
import { isThreadReply } from '../shared/chat-threading';
import type { ChatTimers } from '../shared/chat-timers';
import { chatTsOf } from '../shared/chat-ts';

const CLOCK_SKEW_MS = 10_000;
const CHECK_LIMIT_MS = 15_000;
const CHECK_SIZE = 50;
const FORMATTING = /[*_~`]/g;
const WHITESPACE = /\s+/g;

export interface ChatDeliveryBaseline {
  readonly since: ChatTs;
  readonly known: ReadonlySet<ChatTs>;
}

const normalized = (text: string): string =>
  text.replace(FORMATTING, '').replace(WHITESPACE, ' ').trim();

const readableText = (text: string, members: ChatMembersById): string =>
  splitChatOutgoingText(text)
    .map((part) =>
      part.type === 'text'
        ? part.text
        : `@${members.get(part.memberId)?.displayName ?? part.memberId}`,
    )
    .join('');

export class ChatDeliveryCheck {
  constructor(
    private readonly deps: Pick<ChatDeps, 'repositories' | 'clock' | 'logger'>,
    private readonly gateway: ChatGateway,
    private readonly members: ChatMemberDirectory,
    private readonly timers: ChatTimers,
  ) {}

  async baseline(input: SendChatMessageInput): Promise<ChatDeliveryBaseline> {
    const { messages } = this.deps.repositories;
    const { conversationId, threadTs } = input;
    const known =
      threadTs === null
        ? (await messages.page({ conversationId, before: null, limit: CHECK_SIZE })).messages
        : await messages.thread(conversationId, threadTs);
    return {
      since: chatTsOf(new Date(this.deps.clock.now().getTime() - CLOCK_SKEW_MS)),
      known: new Set(known.map(({ ts }) => ts)),
    };
  }

  find(
    context: ChatConversationContext,
    input: SendChatMessageInput,
    baseline: ChatDeliveryBaseline,
  ): Promise<RemoteChatMessage | null> {
    return answerWithin(this.search(context, input, baseline), CHECK_LIMIT_MS, this.timers);
  }

  private async search(
    context: ChatConversationContext,
    input: SendChatMessageInput,
    baseline: ChatDeliveryBaseline,
  ): Promise<RemoteChatMessage | null> {
    try {
      const recent = await this.recent(context, input.threadTs, baseline.since);
      const mentioned = splitChatOutgoingText(input.text).flatMap((part) =>
        part.type === 'member' ? [part.memberId] : [],
      );
      const members = await this.members.resolve(context.connection, mentioned);
      const expected = new Set([
        normalized(input.text),
        normalized(readableText(input.text, members)),
        normalized(readableText(input.text, new Map())),
      ]);
      const delivered = recent.find(
        (message) =>
          message.authorId === context.connection.selfMemberId &&
          compareChatTs(message.ts, baseline.since) >= 0 &&
          !baseline.known.has(message.ts) &&
          isThreadReply(message) === (input.threadTs !== null) &&
          expected.has(normalized(message.text)),
      );
      return delivered ?? null;
    } catch (error) {
      this.deps.logger.warn('Failed to check whether a chat message was delivered', {
        conversationId: input.conversationId,
        error,
      });
      return null;
    }
  }

  private async recent(
    { connection, externalId }: ChatConversationContext,
    threadTs: ChatTs | null,
    oldest: ChatTs,
  ): Promise<RemoteChatMessage[]> {
    const page = await this.gateway.call(connection.id, (provider, access) => {
      const range = { externalId, cursor: null, limit: CHECK_SIZE };
      return threadTs === null
        ? provider.history(access, { ...range, oldest: null, latest: null })
        : provider.replies(access, { ...range, oldest, threadTs });
    });
    return page.messages;
  }
}
