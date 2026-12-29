import {
  type ChatConnectionId,
  type ChatConversationId,
  type ChatTs,
  compareChatTs,
  type MarkChatReadInput,
  parseChatConversationId,
} from '@relay/shared/domain';
import { ChatRateLimitedError } from '../../../errors';
import type { ChatDeps } from '../../../ports/chat';
import type { ChatActivity } from '../shared/chat-activity';
import { isChatAuthFailure } from '../shared/chat-failures';
import type { ChatGateway } from '../shared/chat-gateway';
import type { ChatLookup } from '../shared/chat-lookup';
import type { ChatTimerHandle, ChatTimers } from '../shared/chat-timers';
import { laterChatTs } from '../shared/chat-ts';

export const CHAT_READ_DELAY_MS = 5_000;
const MAX_ATTEMPTS = 3;

interface PendingRead {
  readonly ts: ChatTs;
  readonly timer: ChatTimerHandle;
}

export interface ChatReadMarkerParts {
  readonly gateway: ChatGateway;
  readonly lookup: ChatLookup;
  readonly activity: ChatActivity;
  readonly timers: ChatTimers;
}

export class ChatReadMarker {
  private readonly pending = new Map<ChatConversationId, PendingRead>();
  private readonly reporting = new Map<ChatConversationId, symbol>();

  constructor(
    private readonly deps: Pick<ChatDeps, 'repositories' | 'logger'>,
    private readonly parts: ChatReadMarkerParts,
  ) {}

  async markRead({ conversationId, ts }: MarkChatReadInput): Promise<void> {
    const { conversation } = await this.parts.lookup.writableConversation(conversationId);
    const { lastReadTs } = conversation;
    if (lastReadTs !== null && compareChatTs(ts, lastReadTs) <= 0) {
      return;
    }
    await this.parts.activity.refresh(conversationId, ts);
    this.schedule(conversationId, ts, 0, CHAT_READ_DELAY_MS);
  }

  clear(): void {
    this.pending.forEach(({ timer }) => {
      timer.cancel();
    });
    this.pending.clear();
    this.reporting.clear();
  }

  async flush(): Promise<void> {
    const waiting = [...this.pending];
    this.clear();
    await Promise.all(waiting.map(([id, { ts }]) => this.report(id, ts, MAX_ATTEMPTS)));
  }

  drop(connectionId: ChatConnectionId): void {
    [...this.pending]
      .filter(([id]) => parseChatConversationId(id).connectionId === connectionId)
      .forEach(([id, { timer }]) => {
        timer.cancel();
        this.pending.delete(id);
      });
    [...this.reporting.keys()]
      .filter((id) => parseChatConversationId(id).connectionId === connectionId)
      .forEach((id) => this.reporting.delete(id));
  }

  private schedule(id: ChatConversationId, ts: ChatTs, attempts: number, delayMs: number): void {
    const waiting = this.pending.get(id);
    if (waiting !== undefined) {
      this.pending.set(id, { ...waiting, ts: laterChatTs(waiting.ts, ts) ?? ts });
      return;
    }
    const timer = this.parts.timers.after(delayMs, () => {
      const due = this.pending.get(id);
      this.pending.delete(id);
      void this.report(id, due?.ts ?? ts, attempts + 1);
    });
    this.pending.set(id, { ts, timer });
  }

  private async report(id: ChatConversationId, ts: ChatTs, attempts: number): Promise<void> {
    const { connectionId, externalId } = parseChatConversationId(id);
    const report = Symbol(id);
    this.reporting.set(id, report);
    try {
      if (await this.isOutdated(id, ts)) {
        return;
      }
      await this.parts.gateway.call(connectionId, (provider, access) =>
        provider.markRead(access, { externalId, ts }),
      );
    } catch (error) {
      this.deps.logger.warn('Failed to mark a chat conversation as read', {
        conversationId: id,
        attempts,
        error,
      });
      const isDropped = this.reporting.get(id) !== report;
      if (isDropped || attempts >= MAX_ATTEMPTS || isChatAuthFailure(error)) {
        return;
      }
      const delayMs = error instanceof ChatRateLimitedError ? error.retryAfterMs : 0;
      this.schedule(id, ts, attempts, Math.max(CHAT_READ_DELAY_MS, delayMs));
    } finally {
      this.finish(id, report);
    }
  }

  private finish(id: ChatConversationId, report: symbol): void {
    if (this.reporting.get(id) !== report) {
      return;
    }
    this.reporting.delete(id);
  }

  private async isOutdated(id: ChatConversationId, ts: ChatTs): Promise<boolean> {
    const conversation = await this.deps.repositories.conversations.findById(id);
    const lastReadTs = conversation?.lastReadTs ?? null;
    return conversation === null || (lastReadTs !== null && compareChatTs(lastReadTs, ts) > 0);
  }
}
