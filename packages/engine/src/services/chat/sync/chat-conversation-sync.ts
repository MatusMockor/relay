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
import type { ChatActivity } from '../shared/chat-activity';
import type { ChatGateway } from '../shared/chat-gateway';
import type { ChatIngest, SyncStateStep } from '../shared/chat-ingest';
import { isRetained, retentionCutoff, retentionCutoffTs } from '../shared/chat-retention-window';
import { byChatTs } from '../shared/chat-threading';
import { chatTsOf, laterChatTs, newestTsOf, oldestTsOf, precedingChatTs } from '../shared/chat-ts';
import { isChatAuthFailure } from '../shared/chat-failures';
import { RateLimitedError } from '../../../errors';

const BEGINNING_TS: ChatTs = '0000000000.000000';
const REFRESH_SIZE = 50;
const SETTLED_AFTER_MS = 60_000;

interface Pass {
  readonly connection: ChatConnectionRecord;
  readonly conversation: ChatConversation;
  readonly oldest: ChatTs | null;
}

export class ChatConversationSync {
  constructor(
    private readonly deps: Pick<ChatDeps, 'repositories' | 'clock'>,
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
    const records = await this.ingest.apply({
      connection: pass.connection,
      conversationId: pass.conversation.id,
      messages: page.messages,
      source: 'page',
      announce: true,
      requestedAt,
      syncState: this.begun(pass.conversation.id, page),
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
    const requestedAt = this.ingest.position();
    let calls = 0;
    let cursor: string | null = null;
    while (signal?.aborted !== true) {
      const page: RemoteChatMessagePage = await this.fetch(pass, cursor, signal);
      calls += 1;
      page.messages.forEach(({ ts }) => seen.add(ts));
      const batch = {
        connection: pass.connection,
        conversationId: pass.conversation.id,
        messages: page.messages,
        source: 'page',
        announce: true,
        requestedAt,
      } as const;
      if (page.nextCursor === null) {
        const removedIds = known.filter(({ ts }) => !seen.has(ts)).map(({ id }) => id);
        await this.ingest.apply({ ...batch, removedIds, syncState: this.resumed(seen) });
        return calls;
      }
      await this.ingest.apply(batch);
      cursor = page.nextCursor;
    }
    return calls;
  }

  private async settledMessages(
    conversationId: ChatConversationId,
  ): Promise<readonly ChatMessageRecord[]> {
    const settledAt = new Date(this.deps.clock.now().getTime() - SETTLED_AFTER_MS);
    const page = await this.deps.repositories.messages.page({
      conversationId,
      before: chatTsOf(settledAt),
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
    return this.gateway.fetch(
      pass.connection.id,
      (provider, access) =>
        provider.history(access, {
          externalId,
          oldest: pass.oldest,
          latest: null,
          cursor,
          limit: MAX_CHAT_PAGE_SIZE,
        }),
      signal,
    );
  }

  private begun(conversationId: ChatConversationId, page: RemoteChatMessagePage): SyncStateStep {
    const syncedAt = this.deps.clock.now().toISOString();
    return (current) =>
      current ?? {
        conversationId,
        newestTs: newestTsOf(page.messages),
        oldestTs: oldestTsOf(page.messages),
        historyComplete: page.nextCursor === null,
        syncedAt,
      };
  }

  private resumed(seen: ReadonlySet<ChatTs>): SyncStateStep {
    const syncedAt = this.deps.clock.now().toISOString();
    const fetched = [...seen].map((ts) => ({ ts }));
    return (current) => {
      if (current === null) {
        return null;
      }
      return {
        ...current,
        newestTs: laterChatTs(current.newestTs, newestTsOf(fetched)),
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
