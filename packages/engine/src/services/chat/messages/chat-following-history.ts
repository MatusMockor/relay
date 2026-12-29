import { type ChatTs, compareChatTs } from '@relay/shared/domain';
import type { RemoteChatMessage } from '../../../model/chat';
import type { ChatDeps } from '../../../ports/chat';
import type { ChatGateway } from '../shared/chat-gateway';
import type { ChatConversationContext } from '../shared/chat-lookup';
import { chatTsOf } from '../shared/chat-ts';
import {
  ChatFollowingSearch,
  type FollowingPage,
  type FollowingSpan,
} from './chat-following-search';

const SPAN_PAGE_SIZE = 200;
export const MAX_FOLLOWING_REQUESTS = 6;
export const MAX_NARROWING_REQUESTS = 30;

export class ChatFollowingHistory {
  constructor(
    private readonly deps: Pick<ChatDeps, 'clock'>,
    private readonly gateway: ChatGateway,
  ) {}

  async after(
    context: ChatConversationContext,
    ts: ChatTs,
    limit: number,
  ): Promise<readonly RemoteChatMessage[]> {
    const search = new ChatFollowingSearch(ts);
    const now = chatTsOf(this.deps.clock.now());
    for (let request = 1; request <= MAX_NARROWING_REQUESTS; request += 1) {
      const span = search.next();
      const page = await this.page(context, span);
      if (page.hasMore && page.messages.length === 0) {
        return search.found;
      }
      search.take(span, page);
      const { length } = search.found;
      const isEnough = length >= limit || (length > 0 && request >= MAX_FOLLOWING_REQUESTS);
      if (isEnough || (!page.hasMore && compareChatTs(span.end, now) >= 0)) {
        return search.found;
      }
    }
    return search.found;
  }

  private async page(
    { connection, externalId }: ChatConversationContext,
    { floor, end }: FollowingSpan,
  ): Promise<FollowingPage> {
    const page = await this.gateway.call(connection.id, (provider, access) =>
      provider.history(access, {
        externalId,
        oldest: floor,
        latest: end,
        cursor: null,
        limit: SPAN_PAGE_SIZE,
        awaited: true,
      }),
    );
    return { messages: page.messages, hasMore: page.nextCursor !== null || page.hasMore === true };
  }
}
