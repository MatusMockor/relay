import { type ChatTs, compareChatTs } from '@relay/shared/domain';
import type { RemoteChatMessage, RemoteChatMessagePage } from '../../../model/chat';
import type { ChatDeps } from '../../../ports/chat';
import type { ChatGateway } from '../shared/chat-gateway';
import type { ChatConversationContext } from '../shared/chat-lookup';
import { chatTsOf, oldestTsOf, precedingChatTs } from '../shared/chat-ts';

const FIRST_SPAN_MS = 60 * 60 * 1_000;
const MIN_SPAN_MS = 1_000;
const GROWTH = 12;
const DENSITY_MARGIN = 0.75;
const SPAN_PAGE_SIZE = 200;
export const MAX_FOLLOWING_REQUESTS = 6;

interface Span {
  readonly floor: ChatTs;
  readonly lengthMs: number;
  readonly ceiling: ChatTs | null;
  readonly crowded: boolean;
}

const timeOf = (ts: ChatTs): number => Math.floor(Number(ts) * 1_000);

const endOf = ({ floor, lengthMs, ceiling }: Span): ChatTs => {
  const end = chatTsOf(new Date(timeOf(floor) + Math.max(MIN_SPAN_MS, Math.ceil(lengthMs))));
  return ceiling !== null && compareChatTs(end, ceiling) > 0 ? ceiling : end;
};

const longer = (span: Span, end: ChatTs): Span => ({
  floor: precedingChatTs(end),
  lengthMs: span.lengthMs * GROWTH,
  ceiling: span.ceiling === end ? null : span.ceiling,
  crowded: false,
});

const shorter = (span: Span, end: ChatTs, ceiling: ChatTs): Span => ({
  floor: span.floor,
  lengthMs: span.crowded
    ? (timeOf(end) - timeOf(ceiling)) * DENSITY_MARGIN
    : timeOf(ceiling) - timeOf(span.floor) + 1,
  ceiling,
  crowded: true,
});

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
    const found: RemoteChatMessage[] = [];
    const now = chatTsOf(this.deps.clock.now());
    let span: Span = { floor: ts, lengthMs: FIRST_SPAN_MS, ceiling: null, crowded: false };
    for (let request = 0; request < MAX_FOLLOWING_REQUESTS; request += 1) {
      const end = endOf(span);
      const page = await this.page(context, span.floor, end);
      const oldest = oldestTsOf(page.messages);
      if (page.hasMore && oldest === null) {
        return found;
      }
      if (page.hasMore && oldest !== null) {
        span = shorter(span, end, oldest);
        continue;
      }
      found.push(...page.messages);
      if (found.length >= limit || compareChatTs(end, now) >= 0) {
        return found;
      }
      span = longer(span, end);
    }
    return found;
  }

  private async page(
    { connection, externalId }: ChatConversationContext,
    oldest: ChatTs,
    latest: ChatTs,
  ): Promise<Pick<RemoteChatMessagePage, 'messages'> & { readonly hasMore: boolean }> {
    const page = await this.gateway.call(connection.id, (provider, access) =>
      provider.history(access, {
        externalId,
        oldest,
        latest,
        cursor: null,
        limit: SPAN_PAGE_SIZE,
        awaited: true,
      }),
    );
    return { messages: page.messages, hasMore: page.nextCursor !== null || page.hasMore === true };
  }
}
