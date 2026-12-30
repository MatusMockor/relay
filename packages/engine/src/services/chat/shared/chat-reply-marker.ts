import {
  type ChatConversation,
  type ChatTs,
  compareChatTs,
  isChatThreadOnly,
} from '@relay/shared/domain';
import type { ChatMessageRecord, RemoteChatMessage } from '../../../model/chat';
import type { ChatDeps } from '../../../ports/chat';
import { isThreadReply } from './chat-threading';
import { laterChatTs, newestTsOf } from './chat-ts';

export interface ReplyArrivals {
  readonly conversation: ChatConversation;
  readonly messages: readonly RemoteChatMessage[];
  readonly records: readonly ChatMessageRecord[];
  readonly source: 'live' | 'page';
  readonly isRewrite: boolean;
}

interface ThreadState {
  readonly readTs: ChatTs | null;
  readonly isJoined: boolean;
}

export class ChatReplyMarker {
  private readonly threads = new Map<ChatTs, Promise<ThreadState>>();

  constructor(
    private readonly deps: Pick<ChatDeps, 'repositories'>,
    private readonly arrivals: ReplyArrivals,
  ) {}

  async mark(
    stored: ChatMessageRecord | null,
    message: ChatMessageRecord,
  ): Promise<ChatMessageRecord> {
    return { ...message, awaitsOwner: await this.awaitsOwner(stored, message) };
  }

  private async awaitsOwner(
    stored: ChatMessageRecord | null,
    message: ChatMessageRecord,
  ): Promise<boolean> {
    const { ts, threadTs, mentionsSelf } = message;
    if (threadTs === null || !this.canAwait(message)) {
      return false;
    }
    const { readTs, isJoined } = await this.threadOf(threadTs);
    if (!mentionsSelf && !isJoined) {
      return false;
    }
    if (stored?.awaitsOwner === true) {
      return true;
    }
    if (readTs !== null && compareChatTs(ts, readTs) <= 0) {
      return false;
    }
    return this.isNews(stored, message) || (await this.isMissed(stored, message));
  }

  private canAwait(message: ChatMessageRecord): boolean {
    if (!isThreadReply(message) || message.isOwn || message.isSystem) {
      return false;
    }
    return isChatThreadOnly(message) || !(message.mentionsSelf || this.isPersonal());
  }

  private isPersonal(): boolean {
    const { kind } = this.arrivals.conversation;
    return kind === 'direct' || kind === 'group';
  }

  private isNews(stored: ChatMessageRecord | null, message: ChatMessageRecord): boolean {
    const { source, isRewrite } = this.arrivals;
    if (source === 'live' && !isRewrite) {
      return true;
    }
    if (stored === null || stored.mentionsSelf || !message.mentionsSelf) {
      return false;
    }
    return isRewrite || stored.editedAt !== message.editedAt;
  }

  private async isMissed(
    stored: ChatMessageRecord | null,
    { threadTs, sentAt }: ChatMessageRecord,
  ): Promise<boolean> {
    const { conversation, messages, source, isRewrite } = this.arrivals;
    const isUnknownEdit = isRewrite && stored === null;
    const isUnreadElsewhere =
      source === 'page' &&
      messages.some((parent) => parent.ts === threadTs && parent.threadReadTs !== null);
    if (!isUnknownEdit && !isUnreadElsewhere) {
      return false;
    }
    const since = await this.deps.repositories.threadReads.trackedSince(conversation.id);
    return since !== null && Date.parse(sentAt) > Date.parse(since);
  }

  private threadOf(threadTs: ChatTs): Promise<ThreadState> {
    const known = this.threads.get(threadTs) ?? this.readThread(threadTs);
    this.threads.set(threadTs, known);
    return known;
  }

  private async readThread(threadTs: ChatTs): Promise<ThreadState> {
    const { conversation, messages, records } = this.arrivals;
    const { repositories } = this.deps;
    const [stored, readTs] = await Promise.all([
      repositories.messages.thread(conversation.id, threadTs),
      repositories.threadReads.find(conversation.id, threadTs),
    ]);
    const arriving = records.filter((record) => (record.threadTs ?? record.ts) === threadTs);
    const own = [...stored, ...arriving].filter(({ isOwn }) => isOwn);
    const isStartedByOwner = messages.some(
      (message) => message.threadTs === threadTs && message.threadIsOwn,
    );
    return {
      readTs: laterChatTs(readTs, newestTsOf(own)),
      isJoined: conversation.kind === 'direct' || isStartedByOwner || own.length > 0,
    };
  }
}
