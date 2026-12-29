import {
  type ChatConversation,
  type ChatConversationId,
  type ChatMessageId,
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
import { chatTsOf, followingChatTs, laterChatTs, newestTsOf, oldestTsOf } from '../shared/chat-ts';
import { isChatAuthFailure } from '../shared/chat-failures';
import { RateLimitedError } from '../../../errors';

export type ChatSyncDepth = 'catchUp' | 'refresh';

const REFRESH_SIZE = 50;

interface Pass {
  readonly connection: ChatConnectionRecord;
  readonly conversation: ChatConversation;
  readonly state: ChatSyncState | null;
  readonly from: ChatTs;
  readonly rereads: boolean;
  readonly limit: number;
}

export class ChatConversationSync {
  constructor(
    private readonly deps: Pick<ChatDeps, 'repositories' | 'clock'>,
    private readonly gateway: ChatGateway,
    private readonly ingest: ChatIngest,
    private readonly activity: ChatActivity,
  ) {}

  async sync(
    conversation: ChatConversation,
    depth: ChatSyncDepth,
    signal?: AbortSignal,
  ): Promise<number> {
    const connection = await this.gateway.connection(conversation.connectionId);
    const state = await this.deps.repositories.syncStates.find(conversation.id);
    if (state === null) {
      await this.startReading(connection, conversation);
    }
    const cutoffTs = retentionCutoffTs(this.deps.clock);
    const rereads = state === null || depth === 'refresh';
    return this.run(
      {
        connection,
        conversation,
        state,
        from: laterChatTs(state?.newestTs ?? null, cutoffTs) ?? cutoffTs,
        rereads,
        limit: state !== null && rereads ? REFRESH_SIZE : MAX_CHAT_PAGE_SIZE,
      },
      signal,
    );
  }

  async syncReadState(conversation: ChatConversation): Promise<void> {
    const { externalId } = parseChatConversationId(conversation.id);
    const remote = await this.gateway.call(conversation.connectionId, (provider, access) =>
      provider.conversation(access, externalId),
    );
    if (remote?.lastReadTs == null) {
      return;
    }
    await this.activity.refresh(conversation.id, remote.lastReadTs);
  }

  private async run(pass: Pass, signal: AbortSignal | undefined): Promise<number> {
    let calls = 0;
    let cursor: string | null = null;
    let newestTs: ChatTs | null = null;
    while (signal?.aborted !== true) {
      const page: RemoteChatMessagePage = await this.fetch(pass, cursor);
      calls += 1;
      newestTs = laterChatTs(newestTs, newestTsOf(page.messages));
      const done = this.isDone(pass, page);
      const records = await this.ingest.apply({
        connection: pass.connection,
        conversationId: pass.conversation.id,
        messages: page.messages,
        source: 'page',
        announce: true,
        removedIds: pass.rereads ? await this.missingFrom(pass, page) : [],
        ...(done ? { syncState: this.finished(pass.conversation.id, page, newestTs) } : {}),
      });
      if (pass.state === null) {
        await this.keepOrder(pass.conversation.id, records);
      }
      if (done) {
        break;
      }
      cursor = page.nextCursor;
    }
    return calls;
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

  private fetch(pass: Pass, cursor: string | null): Promise<RemoteChatMessagePage> {
    const { externalId } = parseChatConversationId(pass.conversation.id);
    return this.gateway.call(pass.connection.id, (provider, access) =>
      provider.history(access, {
        externalId,
        oldest: pass.rereads ? null : pass.from,
        latest: null,
        cursor,
        limit: pass.limit,
      }),
    );
  }

  private isDone(pass: Pass, page: RemoteChatMessagePage): boolean {
    if (page.nextCursor === null || pass.state === null) {
      return true;
    }
    const oldest = oldestTsOf(page.messages);
    return pass.rereads && oldest !== null && compareChatTs(oldest, pass.from) <= 0;
  }

  private finished(
    conversationId: ChatConversationId,
    page: RemoteChatMessagePage,
    newestTs: ChatTs | null,
  ): SyncStateStep {
    const syncedAt = this.deps.clock.now().toISOString();
    return (current) => ({
      conversationId,
      newestTs: laterChatTs(current?.newestTs ?? null, newestTs),
      oldestTs: current?.oldestTs ?? oldestTsOf(page.messages),
      historyComplete: current?.historyComplete ?? page.nextCursor === null,
      syncedAt,
    });
  }

  private async missingFrom(pass: Pass, page: RemoteChatMessagePage): Promise<ChatMessageId[]> {
    const newest = newestTsOf(page.messages);
    const oldest = oldestTsOf(page.messages);
    if (newest === null || oldest === null) {
      return [];
    }
    const present = new Set(page.messages.map(({ ts }) => ts));
    const local = await this.deps.repositories.messages.page({
      conversationId: pass.conversation.id,
      before: followingChatTs(newest),
      limit: MAX_CHAT_PAGE_SIZE,
    });
    return local.messages
      .filter(({ ts }) => compareChatTs(ts, oldest) >= 0 && !present.has(ts))
      .map(({ id }) => id);
  }

  private async startReading(
    connection: ChatConnectionRecord,
    conversation: ChatConversation,
  ): Promise<void> {
    await this.syncReadState(conversation).catch((error: unknown) => {
      if (isChatAuthFailure(error) || error instanceof RateLimitedError) {
        throw error;
      }
    });
    const current = await this.deps.repositories.conversations.findById(conversation.id);
    if (current === null || current.lastReadTs !== null) {
      return;
    }
    await this.activity.refresh(conversation.id, chatTsOf(new Date(connection.createdAt)));
  }
}
