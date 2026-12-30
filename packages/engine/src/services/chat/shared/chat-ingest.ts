import {
  type ChatConversation,
  chatConversationId,
  type ChatConversationId,
  chatMessageId,
  type ChatMessageId,
  type MarkChatThreadReadInput,
  parseChatMessageId,
} from '@relay/shared/domain';
import type {
  ChatConnectionRecord,
  ChatMessageRecord,
  ChatSyncState,
  RemoteChatMessage,
} from '../../../model/chat';
import type { ChatDeps } from '../../../ports/chat';
import { KeyedSerializer } from '../../shared/keyed-serializer';
import type { ChatActivity } from './chat-activity';
import {
  type AnnouncedMessage,
  announceMessages,
  rewriteKindOf,
  type UnstoredChange,
} from './chat-announcements';
import type { ChatMemberDirectory } from './chat-member-directory';
import { memberIdsToResolve, toChatMessageRecord } from './chat-message-mapper';
import { type ChatMessageSource, isSameChatMessage, mergeChatMessage } from './chat-message-merge';
import { ChatRecentChanges } from './chat-recent-changes';
import { ChatReplyCounter } from './chat-reply-counter';
import { ChatReplyMarker } from './chat-reply-marker';
import { isRetained, retentionCutoff } from './chat-retention-window';
import { threadReadsOf } from './chat-thread-reads';
import { isThreadReply } from './chat-threading';

export type SyncStateStep = (current: ChatSyncState | null) => ChatSyncState | null;

export interface ChatIngestRequest {
  readonly connection: ChatConnectionRecord;
  readonly conversationId: ChatConversationId;
  readonly messages: readonly RemoteChatMessage[];
  readonly source: Exclude<ChatMessageSource, 'stalePage'>;
  readonly announce: boolean;
  readonly isRewrite?: boolean;
  readonly requestedAt?: number;
  readonly removedIds?: readonly ChatMessageId[];
  readonly syncState?: SyncStateStep;
}

export type ChatMessageChange = (message: ChatMessageRecord) => ChatMessageRecord;

interface Changes {
  readonly saved: readonly ChatMessageRecord[];
  readonly removed: readonly ChatMessageRecord[];
  readonly syncState?: ChatSyncState | null;
  readonly edited: readonly ChatMessageRecord[];
  readonly unstored?: readonly UnstoredChange[];
  readonly areRepliesRead?: boolean;
}

interface Announcing {
  readonly announce: boolean;
  readonly isRewrite?: boolean;
}

const changesAttention = ({ saved, removed, areRepliesRead = false }: Changes): boolean =>
  areRepliesRead || removed.length > 0 || saved.some(isThreadReply);

export class ChatIngest {
  private readonly serializer = new KeyedSerializer();
  private readonly removals: ChatRecentChanges;
  private readonly edits: ChatRecentChanges;
  private readonly replies: ChatReplyCounter;

  constructor(
    private readonly deps: Pick<ChatDeps, 'repositories' | 'events' | 'clock'>,
    private readonly members: ChatMemberDirectory,
    private readonly activity: ChatActivity,
  ) {
    this.removals = new ChatRecentChanges(deps.clock);
    this.edits = new ChatRecentChanges(deps.clock);
    this.replies = new ChatReplyCounter(deps);
  }

  position(): number {
    return this.edits.position();
  }

  async apply(request: ChatIngestRequest): Promise<ChatMessageRecord[]> {
    const records = await this.toRecords(request.connection, request.messages);
    await this.exclusive(request.conversationId, request, async (conversation) => {
      const areRepliesRead = await this.deps.repositories.threadReads.advance(
        conversation.id,
        threadReadsOf(request.messages, records),
      );
      const removed = await this.stored(request.removedIds ?? []);
      const saved = await this.changedOf(records, request, conversation);
      const syncState = await this.nextState(request);
      const edited = [...(request.source === 'live' ? saved : []), ...removed];
      const unstored = await this.unstoredOf(records, request);
      return { saved, removed, syncState, edited, unstored, areRepliesRead };
    });
    return records;
  }

  async modify(
    id: ChatMessageId,
    change: ChatMessageChange,
    known: ChatMessageRecord | null = null,
  ): Promise<ChatMessageRecord | null> {
    let result: ChatMessageRecord | null = null;
    const { conversationId } = parseChatMessageId(id);
    await this.exclusive(conversationId, { announce: true }, async () => {
      const stored = await this.find(id);
      const current = stored ?? known;
      if (current === null) {
        return { saved: [], removed: [], edited: [] };
      }
      const next = change(current);
      result = next;
      const changed = isSameChatMessage(current, next) ? [] : [next];
      if (stored !== null) {
        return { saved: changed, removed: [], edited: changed };
      }
      const kind = rewriteKindOf(next, current);
      const unstored = changed.map((message) => ({ message, kind }));
      return { saved: [], removed: [], edited: [], unstored };
    });
    return result;
  }

  async remove(id: ChatMessageId, message: AnnouncedMessage): Promise<void> {
    const { conversationId } = parseChatMessageId(id);
    const isRepeated = this.removals.has(id);
    this.removals.add([id]);
    await this.exclusive(conversationId, { announce: true }, async () => {
      const removed = await this.stored([id]);
      const saved = await this.replies.rootsWithout(removed);
      const isAnnounced = isRepeated || removed.length > 0;
      const unstored = isAnnounced ? [] : [{ message, kind: 'removed' as const }];
      return { saved, removed, edited: saved, unstored };
    });
  }

  async readThread({ conversationId, threadTs, ts }: MarkChatThreadReadInput): Promise<void> {
    await this.exclusive(conversationId, { announce: false }, async () => {
      const reads = new Map([[threadTs, ts]]);
      const areRepliesRead = await this.deps.repositories.threadReads.advance(
        conversationId,
        reads,
      );
      return { saved: [], removed: [], edited: [], areRepliesRead };
    });
  }

  wasRemoved(id: ChatMessageId): boolean {
    return this.removals.has(id);
  }

  private noteEdits(saved: readonly ChatMessageRecord[]): void {
    if (saved.length === 0) {
      return;
    }
    this.edits.add(saved.map(({ id }) => id));
  }

  private async toRecords(
    connection: ChatConnectionRecord,
    messages: readonly RemoteChatMessage[],
  ): Promise<ChatMessageRecord[]> {
    const members = await this.members.resolve(connection, messages.flatMap(memberIdsToResolve));
    return messages
      .filter(({ externalId, ts }) => {
        const conversationId = chatConversationId(connection.id, externalId);
        return !this.removals.has(chatMessageId(conversationId, ts));
      })
      .map((message) => toChatMessageRecord(connection, message, members));
  }

  private async exclusive(
    conversationId: ChatConversationId,
    { announce, isRewrite = false }: Announcing,
    work: (conversation: ChatConversation) => Promise<Changes>,
  ): Promise<void> {
    await this.serializer.run(conversationId, async () => {
      const conversation = await this.deps.repositories.conversations.findById(conversationId);
      if (conversation === null) {
        return;
      }
      const changes = await work(conversation);
      const { saved, removed, unstored = [] } = changes;
      const previous = announce ? await this.stored(saved.map(({ id }) => id)) : [];
      await this.write(conversationId, changes);
      this.noteEdits(changes.edited);
      const hasChanges = saved.length + removed.length > 0;
      const isRefreshed = hasChanges && (await this.activity.refresh(conversationId));
      const isAnnounced = isRefreshed || (announce && hasChanges);
      if (!isAnnounced && changesAttention(changes)) {
        await this.deps.events.publish({ type: 'conversation.changed', conversationId });
      }
      if (!announce) {
        return;
      }
      const unknownKind = isRewrite ? 'edited' : 'added';
      const announced = { saved, removed, previous, unstored, unknownKind } as const;
      await announceMessages(this.deps.events, conversationId, announced);
    });
  }

  private async write(
    conversationId: ChatConversationId,
    { saved, removed, syncState = null }: Changes,
  ): Promise<void> {
    if (saved.length + removed.length === 0 && syncState === null) {
      return;
    }
    const removedIds = removed.map(({ id }) => id);
    await this.deps.repositories.messages.applyBatch({
      conversationId,
      messages: saved,
      removedIds,
      syncState,
    });
  }

  private async changedOf(
    records: readonly ChatMessageRecord[],
    { source, requestedAt, messages, isRewrite = false }: ChatIngestRequest,
    conversation: ChatConversation,
  ): Promise<ChatMessageRecord[]> {
    const cutoff = retentionCutoff(this.deps.clock);
    const changed = new Map<ChatMessageId, ChatMessageRecord>();
    const arrivals = { conversation, messages, records, source, isRewrite };
    const marker = new ChatReplyMarker(this.deps, arrivals);
    for (const record of records) {
      if (this.removals.has(record.id)) {
        continue;
      }
      const stored = changed.get(record.id) ?? (await this.find(record.id));
      if (stored === null && !isRetained(record, cutoff)) {
        continue;
      }
      const isStale = requestedAt !== undefined && this.edits.changedAfter(record.id, requestedAt);
      if (isStale && stored === null) {
        continue;
      }
      const merged = await marker.mark(
        stored,
        mergeChatMessage(stored, record, isStale ? 'stalePage' : source),
      );
      if (isSameChatMessage(stored, merged)) {
        continue;
      }
      changed.set(merged.id, merged);
      await this.replies.count(changed, stored === null && source === 'live' ? merged : null);
    }
    return [...changed.values()];
  }

  private async unstoredOf(
    records: readonly ChatMessageRecord[],
    { isRewrite = false }: ChatIngestRequest,
  ): Promise<UnstoredChange[]> {
    if (!isRewrite) {
      return [];
    }
    const cutoff = retentionCutoff(this.deps.clock);
    const old = records.filter(({ id, sentAt }) => {
      return !this.removals.has(id) && !isRetained({ sentAt }, cutoff);
    });
    const stored = new Set((await this.stored(old.map(({ id }) => id))).map(({ id }) => id));
    return old
      .filter(({ id }) => !stored.has(id))
      .map((message) => ({ message, kind: 'edited' as const }));
  }

  private async stored(ids: readonly ChatMessageId[]): Promise<ChatMessageRecord[]> {
    const found = await Promise.all(ids.map((id) => this.find(id)));
    return found.filter((message) => message !== null);
  }

  private find(id: ChatMessageId): Promise<ChatMessageRecord | null> {
    return this.deps.repositories.messages.findById(id);
  }

  private async nextState(request: ChatIngestRequest): Promise<ChatSyncState | null> {
    if (request.syncState === undefined) {
      return null;
    }
    return request.syncState(await this.deps.repositories.syncStates.find(request.conversationId));
  }
}
