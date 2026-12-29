import {
  type ChatMessagePage,
  type ChatTs,
  compareChatTs,
  type ListChatMessagesInput,
} from '@relay/shared/domain';
import type { ChatMessageRecord, ChatSyncState, RemoteChatMessagePage } from '../../../model/chat';
import type { ChatDeps } from '../../../ports/chat';
import type { ChatConversationSync } from '../sync/chat-conversation-sync';
import { ChatGapPatience } from '../shared/chat-gap-patience';
import type { ChatGateway } from '../shared/chat-gateway';
import type { ChatIngest, SyncStateStep } from '../shared/chat-ingest';
import type { ChatConversationContext, ChatLookup } from '../shared/chat-lookup';
import { toChatMessage } from '../shared/chat-message-mapper';
import { retentionCutoffTs } from '../shared/chat-retention-window';
import type { ChatSessionControl } from '../shared/chat-session-control';
import { byChatTs, isInChannel } from '../shared/chat-threading';
import { laterChatTs, oldestTsOf } from '../shared/chat-ts';

export interface ChatPageReaderParts {
  readonly gateway: ChatGateway;
  readonly lookup: ChatLookup;
  readonly ingest: ChatIngest;
  readonly sync: ChatConversationSync;
  readonly sessions: ChatSessionControl;
}

interface Coverage {
  readonly bottom: ChatTs;
  readonly complete: boolean;
}

const MIN_REMOTE_PAGE = 50;

const earlier = (left: ChatTs | null, right: ChatTs): ChatTs =>
  left !== null && compareChatTs(left, right) < 0 ? left : right;

const toPage = (
  messages: readonly ChatMessageRecord[],
  nextBefore: ChatTs | null,
): ChatMessagePage => ({ messages: messages.map(toChatMessage), nextBefore });

export class ChatPageReader {
  private readonly patience = new ChatGapPatience();

  constructor(
    private readonly deps: Pick<ChatDeps, 'repositories' | 'clock' | 'logger'>,
    private readonly parts: ChatPageReaderParts,
  ) {}

  async list(input: ListChatMessagesInput): Promise<ChatMessagePage> {
    const context = await this.parts.lookup.conversation(input.conversationId);
    if (input.before === null) {
      this.parts.sessions.opened(input.conversationId);
    }
    const state = await this.syncedState(context);
    const local = await this.deps.repositories.messages.page(input);
    const coverage = this.coverageOf(state);
    if (coverage.complete) {
      return toPage(local.messages, local.nextBefore);
    }
    const covered = local.messages.filter(({ ts }) => compareChatTs(ts, coverage.bottom) >= 0);
    if (covered.length >= input.limit) {
      return toPage(covered, oldestTsOf(covered));
    }
    return this.extend(context, input, covered, coverage);
  }

  private async syncedState(context: ChatConversationContext): Promise<ChatSyncState | null> {
    const { syncStates } = this.deps.repositories;
    const { id } = context.conversation;
    const state = await syncStates.find(id);
    if (state !== null) {
      return state;
    }
    await this.parts.sync.open(context.conversation);
    return syncStates.find(id);
  }

  private coverageOf(state: ChatSyncState | null): Coverage {
    const cutoffTs = retentionCutoffTs(this.deps.clock);
    const oldestTs = state?.oldestTs ?? null;
    const pruned = oldestTs !== null && compareChatTs(oldestTs, cutoffTs) < 0;
    return {
      bottom: laterChatTs(oldestTs, cutoffTs) ?? cutoffTs,
      complete: state?.historyComplete === true && !pruned,
    };
  }

  private async extend(
    context: ChatConversationContext,
    input: ListChatMessagesInput,
    local: readonly ChatMessageRecord[],
    { bottom }: Coverage,
  ): Promise<ChatMessagePage> {
    const latest = earlier(input.before, bottom);
    const limit = Math.max(MIN_REMOTE_PAGE, input.limit - local.length);
    const requestedAt = this.parts.ingest.position();
    const remote = await this.fetchOlder(context, latest, limit).catch((error: unknown) => {
      if (local.length === 0) {
        throw error;
      }
      this.deps.logger.warn('Failed to load older chat messages', {
        conversationId: input.conversationId,
        error,
      });
      return null;
    });
    if (remote === null) {
      return toPage(local, oldestTsOf(local));
    }
    const reached =
      latest === bottom && !this.patience.holds(input.conversationId, remote.incomplete);
    const records = await this.parts.ingest.apply({
      connection: context.connection,
      conversationId: input.conversationId,
      messages: remote.messages,
      source: 'page',
      announce: false,
      requestedAt,
      ...(reached ? { syncState: this.extended(remote) } : {}),
    });
    const known = new Set(local.map(({ id }) => id));
    const older = records.filter((record) => isInChannel(record) && !known.has(record.id));
    const merged = [...older, ...local].sort(byChatTs);
    const messages = merged.slice(-input.limit);
    const isStart = remote.nextCursor === null && messages.length === merged.length;
    return toPage(messages, isStart ? null : oldestTsOf(messages));
  }

  private fetchOlder(
    { connection, externalId }: ChatConversationContext,
    latest: ChatTs,
    limit: number,
  ): Promise<RemoteChatMessagePage> {
    return this.parts.gateway.call(connection.id, (provider, access) =>
      provider.history(access, { externalId, oldest: null, latest, cursor: null, limit }),
    );
  }

  private extended(remote: RemoteChatMessagePage): SyncStateStep {
    const fetched = oldestTsOf(remote.messages);
    return (current) => {
      if (current === null) {
        return null;
      }
      return {
        ...current,
        oldestTs: current.oldestTs === null ? fetched : earlier(fetched, current.oldestTs),
        historyComplete: current.historyComplete || remote.nextCursor === null,
      };
    };
  }
}
