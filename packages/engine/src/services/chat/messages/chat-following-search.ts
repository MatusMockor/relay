import type { ChatTs } from '@relay/shared/domain';
import type { RemoteChatMessage } from '../../../model/chat';
import { chatTsOf, oldestTsOf, precedingChatTs } from '../shared/chat-ts';

const FIRST_SPAN_MS = 60 * 60 * 1_000;
const MIN_SPAN_MS = 1_000;
const GROWTH = 12;

interface Crowd {
  readonly messages: readonly RemoteChatMessage[];
  readonly from: ChatTs;
  readonly until: ChatTs;
  readonly pageMs: number;
}

export interface FollowingSpan {
  readonly floor: ChatTs;
  readonly end: ChatTs;
}

export interface FollowingPage {
  readonly messages: readonly RemoteChatMessage[];
  readonly hasMore: boolean;
}

const timeOf = (ts: ChatTs): number => Math.floor(Number(ts) * 1_000);

const between = (from: ChatTs, until: ChatTs): number => timeOf(until) - timeOf(from);

const later = (ts: ChatTs, ms: number): ChatTs => chatTsOf(new Date(timeOf(ts) + Math.ceil(ms)));

export class ChatFollowingSearch {
  private readonly contiguous: RemoteChatMessage[] = [];
  private nearest: Crowd | null = null;
  private lengthMs = FIRST_SPAN_MS;

  constructor(private floor: ChatTs) {}

  get found(): readonly RemoteChatMessage[] {
    return this.contiguous;
  }

  next(): FollowingSpan {
    return { floor: this.floor, end: this.end() };
  }

  take({ end }: FollowingSpan, page: FollowingPage): void {
    const joined = this.nearest?.from === end ? this.nearest : null;
    const messages = [...page.messages, ...(joined?.messages ?? [])];
    const until = joined?.until ?? end;
    const from = oldestTsOf(page.messages);
    if (page.hasMore && from !== null) {
      this.nearest = { messages, from, until, pageMs: between(from, end) };
      return;
    }
    this.contiguous.push(...messages);
    this.floor = precedingChatTs(until);
    this.grow(joined);
  }

  private grow(joined: Crowd | null): void {
    if (this.nearest !== joined) {
      return;
    }
    this.nearest = null;
    this.lengthMs *= GROWTH;
  }

  private end(): ChatTs {
    if (this.nearest === null) {
      return later(this.floor, this.lengthMs);
    }
    const { from, pageMs } = this.nearest;
    const unknownMs = between(this.floor, from);
    if (unknownMs <= Math.max(pageMs, MIN_SPAN_MS)) {
      return from;
    }
    return later(this.floor, unknownMs / 2);
  }
}
