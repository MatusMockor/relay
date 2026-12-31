import {
  type ChatConversation,
  type ChatConversationId,
  type ChatTs,
  compareChatTs,
  MAX_CHAT_PAGE_SIZE,
  parseChatConversationId,
} from '@relay/shared/domain';
import type {
  ChatConnectionRecord,
  ChatMessageRecord,
  ChatSyncState,
  RemoteChatMessagePage,
} from '../../../model/chat';
import type { ChatDeps } from '../../../ports/chat';
import { CursorTrail } from '../../shared/cursor-trail';
import type { ChatActivity } from '../shared/chat-activity';
import { ChatGapPatience } from '../shared/chat-gap-patience';
import type { ChatGateway } from '../shared/chat-gateway';
import type { ChatIngest, SyncStateStep } from '../shared/chat-ingest';
import { isRetained, retentionCutoff, retentionCutoffTs } from '../shared/chat-retention-window';
import { settledBefore } from '../shared/chat-settled';
import { byChatTs } from '../shared/chat-threading';
import { chatTsOf, laterChatTs, newestTsOf, oldestTsOf, precedingChatTs } from '../shared/chat-ts';
import { isChatAuthFailure } from '../shared/chat-failures';
import { RateLimitedError } from '../../../errors';

const BEGINNING_TS: ChatTs = '0000000000.000000';
const REFRESH_SIZE = 50;
const MAX_CATCH_UP_PAGES = 200;

interface Pass {
  readonly connection: ChatConnectionRecord;
  readonly conversation: ChatConversation;
  readonly oldest: ChatTs | null;
}

export class ChatConversationSync {
  private readonly patience = new ChatGapPatience();

  constructor(
    private readonly deps: Pick<ChatDeps, 'repositories' | 'clock' | 'logger'>,
    private readonly gateway: ChatGateway,
    private readonly ingest: ChatIngest,
    private readonly activity: ChatActivity,
  ) {}

  async open(conversation: ChatConversation): Promise<void> {
    const connection = await this.gateway.connection(conversation.connectionId);
    await this.begin({ connection, conversation, oldest: null });
  }

  async sync(conversation: ChatConversation, signal?: AbortSignal): Promise<number> {
    const connection = await this.gateway.connection(conversation.connectionId);
    const state = await this.deps.repositories.syncStates.find(conversation.id);
    if (state === null) {
      return this.begin({ connection, conversation, oldest: BEGINNING_TS }, signal);
    }
    const known = await this.settledMessages(conversation.id);
    const oldest = this.resumePoint(state, known);
    return this.resume({ connection, conversation, oldest }, known, signal);
  }

  async syncReadState(conversation: ChatConversation, signal?: AbortSignal): Promise<void> {
    const { externalId } = parseChatConversationId(conversation.id);
    const connection = await this.gateway.connection(conversation.connectionId);
    const remote = await this.gateway.fetch(
      connection.id,
      (provider, access) => provider.conversation(access, externalId),
      signal,
    );
    const lastReadTs = remote?.lastReadTs ?? null;
    if (lastReadTs !== null) {
      await this.activity.refresh(conversation.id, lastReadTs);
      return;
    }
    const current = await this.deps.repositories.conversations.findById(conversation.id);
    if (current === null || current.lastReadTs !== null) {
      return;
    }
    await this.activity.refresh(conversation.id, chatTsOf(new Date(connection.createdAt)));
  }

  private async begin(pass: Pass, signal?: AbortSignal): Promise<number> {
    await this.startReading(pass.conversation, signal);
    const requestedAt = this.ingest.position();
    const page = await this.fetch(pass, null, signal);
    const held = this.holds(pass.conversation.id, page.incomplete);
    const records = await this.ingest.apply({
      connection: pass.connection,
      conversationId: pass.conversation.id,
      messages: page.messages,
      source: 'page',
      announce: true,
      requestedAt,
      syncState: this.begun(pass.conversation.id, page, held),
    });
    await this.keepOrder(pass.conversation.id, records);
    return 1;
  }

  private async resume(
    pass: Pass,
    known: readonly ChatMessageRecord[],
    signal: AbortSignal | undefined,
  ): Promise<number> {
    const seen = new Set<ChatTs>();
    const trail = new CursorTrail(MAX_CATCH_UP_PAGES);
    const requestedAt = this.ingest.position();
    let calls = 0;
    let incomplete = false;
    let cursor: string | null = null;
    while (signal?.aborted !== true) {
      const page: RemoteChatMessagePage = await this.fetch(pass, cursor, signal);
      calls += 1;
      cursor = trail.follow(page.nextCursor);
      incomplete = incomplete || page.incomplete || trail.isCut;
      page.messages.forEach(({ ts }) => seen.add(ts));
      const batch = {
        connection: pass.connection,
        conversationId: pass.conversation.id,
        messages: page.messages,
        source: 'page',
        announce: true,
        requestedAt,
      } as const;
      if (cursor === null) {
        const missing = incomplete ? [] : known.filter(({ ts }) => !seen.has(ts));
        const removedIds = missing.map(({ id }) => id);
        const held = this.holds(pass.conversation.id, incomplete);
        await this.ingest.apply({ ...batch, removedIds, syncState: this.resumed(seen, held) });
        return calls;
      }
      await this.ingest.apply(batch);
    }
    return calls;
  }

  private holds(conversationId: ChatConversationId, incomplete: boolean): boolean {
    const held = this.patience.holds(conversationId, incomplete);
    if (incomplete && !held) {
      this.deps.logger.warn('Moved past chat messages that stay unreadable', { conversationId });
    }
    return held;
  }

  private async settledMessages(
    conversationId: ChatConversationId,
  ): Promise<readonly ChatMessageRecord[]> {
    const page = await this.deps.repositories.messages.page({
      conversationId,
      before: settledBefore(this.deps.clock),
      limit: REFRESH_SIZE,
    });
    return page.messages;
  }

  private resumePoint(state: ChatSyncState, known: readonly ChatMessageRecord[]): ChatTs {
    const cutoffTs = retentionCutoffTs(this.deps.clock);
    const from = laterChatTs(state.newestTs, cutoffTs) ?? cutoffTs;
    const oldestKnown = oldestTsOf(known);
    if (oldestKnown === null || compareChatTs(oldestKnown, from) > 0) {
      return from;
    }
    return precedingChatTs(oldestKnown);
  }

  private async keepOrder(
    id: ChatConversationId,
    records: readonly ChatMessageRecord[],
  ): Promise<void> {
    const newest = [...records].sort(byChatTs).at(-1);
    if (newest === undefined || isRetained(newest, retentionCutoff(this.deps.clock))) {
      return;
    }
    await this.activity.noteExpiredLatest(id, newest);
  }

  private fetch(
    pass: Pass,
    cursor: string | null,
    signal: AbortSignal | undefined,
  ): Promise<RemoteChatMessagePage> {
    const { externalId } = parseChatConversationId(pass.conversation.id);
    return this.gateway.history(
      pass.connection.id,
      { externalId, oldest: pass.oldest, latest: null, cursor, limit: MAX_CHAT_PAGE_SIZE },
      signal,
    );
  }

  private begun(
    conversationId: ChatConversationId,
    page: RemoteChatMessagePage,
    held: boolean,
  ): SyncStateStep {
    const syncedAt = this.deps.clock.now().toISOString();
    const reached = held ? oldestTsOf(page.messages) : newestTsOf(page.messages);
    return (current) =>
      current ?? {
        conversationId,
        newestTs: reached,
        oldestTs: oldestTsOf(page.messages),
        historyComplete: page.nextCursor === null && !held,
        syncedAt,
      };
  }

  private resumed(seen: ReadonlySet<ChatTs>, held: boolean): SyncStateStep {
    const syncedAt = this.deps.clock.now().toISOString();
    const fetched = [...seen].map((ts) => ({ ts }));
    const reached = held ? null : newestTsOf(fetched);
    return (current) => {
      if (current === null) {
        return null;
      }
      return {
        ...current,
        newestTs: laterChatTs(current.newestTs, reached),
        oldestTs: current.oldestTs ?? oldestTsOf(fetched),
        syncedAt,
      };
    };
  }

  private async startReading(
    conversation: ChatConversation,
    signal: AbortSignal | undefined,
  ): Promise<void> {
    await this.syncReadState(conversation, signal).catch((error: unknown) => {
      if (isChatAuthFailure(error) || error instanceof RateLimitedError) {
        throw error;
      }
    });
  }
}
