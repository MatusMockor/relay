import {
  chatConversationId,
  type ChatConversationId,
  chatMessageId,
  type ChatMessageId,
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
import { announceMessages } from './chat-announcements';
import type { ChatMemberDirectory } from './chat-member-directory';
import { memberIdsToResolve, toChatMessageRecord } from './chat-message-mapper';
import { type ChatMessageSource, isSameChatMessage, mergeChatMessage } from './chat-message-merge';
import { ChatRecentChanges } from './chat-recent-changes';
import { isRetained, retentionCutoff } from './chat-retention-window';
import { isThreadReply } from './chat-threading';

export type SyncStateStep = (current: ChatSyncState | null) => ChatSyncState | null;

export interface ChatIngestRequest {
  readonly connection: ChatConnectionRecord;
  readonly conversationId: ChatConversationId;
  readonly messages: readonly RemoteChatMessage[];
  readonly source: Exclude<ChatMessageSource, 'stalePage'>;
  readonly announce: boolean;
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
}

const isAfterLatest = (
  { latestReplyAt }: ChatMessageRecord,
  { sentAt }: ChatMessageRecord,
): boolean => latestReplyAt === null || Date.parse(sentAt) > Date.parse(latestReplyAt);

const withReply = (root: ChatMessageRecord, reply: ChatMessageRecord): ChatMessageRecord => {
  const latestReplyAt = isAfterLatest(root, reply) ? reply.sentAt : root.latestReplyAt;
  return { ...root, replyCount: root.replyCount + 1, latestReplyAt };
};

export class ChatIngest {
  private readonly serializer = new KeyedSerializer();
  private readonly removals: ChatRecentChanges;
  private readonly edits: ChatRecentChanges;

  constructor(
    private readonly deps: Pick<ChatDeps, 'repositories' | 'events' | 'clock'>,
    private readonly members: ChatMemberDirectory,
    private readonly activity: ChatActivity,
  ) {
    this.removals = new ChatRecentChanges(deps.clock);
    this.edits = new ChatRecentChanges(deps.clock);
  }

  position(): number {
    return this.edits.position();
  }

  async apply(request: ChatIngestRequest): Promise<ChatMessageRecord[]> {
    const records = await this.toRecords(request.connection, request.messages);
    await this.exclusive(request.conversationId, request.announce, async () => {
      const removed = await this.stored(request.removedIds ?? []);
      const saved = await this.changedOf(records, request);
      const syncState = await this.nextState(request);
      const edited = [...(request.source === 'live' ? saved : []), ...removed];
      return { saved, removed, syncState, edited };
    });
    return records;
  }

  async modify(id: ChatMessageId, change: ChatMessageChange): Promise<ChatMessageRecord | null> {
    let result: ChatMessageRecord | null = null;
    const { conversationId } = parseChatMessageId(id);
    await this.exclusive(conversationId, true, async () => {
      const current = await this.deps.repositories.messages.findById(id);
      if (current === null) {
        return { saved: [], removed: [], edited: [] };
      }
      const next = change(current);
      result = next;
      const saved = isSameChatMessage(current, next) ? [] : [next];
      return { saved, removed: [], edited: saved };
    });
    return result;
  }

  async remove(id: ChatMessageId): Promise<void> {
    const { conversationId } = parseChatMessageId(id);
    this.removals.add([id]);
    await this.exclusive(conversationId, true, async () => {
      const removed = await this.stored([id]);
      const saved = await this.rootsWithout(removed);
      return { saved, removed, edited: saved };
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
    announce: boolean,
    work: () => Promise<Changes>,
  ): Promise<void> {
    await this.serializer.run(conversationId, async () => {
      if ((await this.deps.repositories.conversations.findById(conversationId)) === null) {
        return;
      }
      const changes = await work();
      const { saved, removed } = changes;
      const previous = announce ? await this.stored(saved.map(({ id }) => id)) : [];
      await this.write(conversationId, changes);
      this.noteEdits(changes.edited);
      if (saved.length + removed.length === 0) {
        return;
      }
      await this.activity.refresh(conversationId);
      if (!announce) {
        return;
      }
      await announceMessages(this.deps.events, conversationId, { saved, removed, previous });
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
    { source, requestedAt }: ChatIngestRequest,
  ): Promise<ChatMessageRecord[]> {
    const cutoff = retentionCutoff(this.deps.clock);
    const changed = new Map<ChatMessageId, ChatMessageRecord>();
    for (const record of records) {
      if (!isRetained(record, cutoff) || this.removals.has(record.id)) {
        continue;
      }
      const stored = changed.get(record.id) ?? (await this.find(record.id));
      const isStale = requestedAt !== undefined && this.edits.changedAfter(record.id, requestedAt);
      if (isStale && stored === null) {
        continue;
      }
      const merged = mergeChatMessage(stored, record, isStale ? 'stalePage' : source);
      if (isSameChatMessage(stored, merged)) {
        continue;
      }
      changed.set(merged.id, merged);
      await this.countReply(changed, stored === null && source === 'live' ? merged : null);
    }
    return [...changed.values()];
  }

  private async countReply(
    changed: Map<ChatMessageId, ChatMessageRecord>,
    reply: ChatMessageRecord | null,
  ): Promise<void> {
    if (reply?.threadTs == null || !isThreadReply(reply)) {
      return;
    }
    const rootId = chatMessageId(reply.conversationId, reply.threadTs);
    const root = changed.get(rootId) ?? (await this.find(rootId));
    if (root === null) {
      return;
    }
    if (await this.isCounted(root, reply)) {
      return;
    }
    changed.set(rootId, withReply(root, reply));
  }

  private async isCounted(root: ChatMessageRecord, reply: ChatMessageRecord): Promise<boolean> {
    if (isAfterLatest(root, reply)) {
      return false;
    }
    const thread = await this.deps.repositories.messages.thread(root.conversationId, root.ts);
    return thread.filter(isThreadReply).length < root.replyCount;
  }

  private async rootsWithout(replies: readonly ChatMessageRecord[]): Promise<ChatMessageRecord[]> {
    const roots: ChatMessageRecord[] = [];
    for (const reply of replies.filter(isThreadReply)) {
      const root =
        reply.threadTs === null
          ? null
          : await this.find(chatMessageId(reply.conversationId, reply.threadTs));
      roots.push(
        ...(root === null ? [] : [{ ...root, replyCount: Math.max(0, root.replyCount - 1) }]),
      );
    }
    return roots;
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
