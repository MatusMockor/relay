import { type ChatConnectionId, type ChatTs, compareChatTs } from '@relay/shared/domain';
import type { RemoteChatMessage } from '../../../model/chat';
import type { Clock } from '../../../ports/clock';
import { settledBefore } from './chat-settled';
import { chatTsOf } from './chat-ts';

export const CHAT_SILENT_AFTER_MESSAGES = 3;
export const CHAT_LISTENING_MARGIN_MS = 60_000;

type HistoryMessage = Pick<RemoteChatMessage, 'externalId' | 'ts' | 'isSystem'>;

export class ChatSilenceWatch {
  private readonly listeningSince = new Map<ChatConnectionId, ChatTs>();
  private readonly missed = new Map<ChatConnectionId, Set<string>>();
  private readonly heardFrom = new Set<ChatConnectionId>();

  constructor(
    private readonly clock: Clock,
    private readonly announce: (id: ChatConnectionId) => void,
  ) {}

  has(id: ChatConnectionId): boolean {
    return (this.missed.get(id)?.size ?? 0) >= CHAT_SILENT_AFTER_MESSAGES;
  }

  opened(id: ChatConnectionId): void {
    const settledAt = this.clock.now().getTime() + CHAT_LISTENING_MARGIN_MS;
    this.listeningSince.set(id, chatTsOf(new Date(settledAt)));
  }

  closed(id: ChatConnectionId): void {
    this.listeningSince.delete(id);
    if (this.has(id)) {
      return;
    }
    this.missed.delete(id);
  }

  heard(id: ChatConnectionId): void {
    const wasSilent = this.has(id);
    this.heardFrom.add(id);
    this.missed.delete(id);
    if (wasSilent) {
      this.announce(id);
    }
  }

  noteHistory(id: ChatConnectionId, messages: readonly HistoryMessage[]): void {
    const since = this.listeningSince.get(id);
    if (since === undefined || this.heardFrom.has(id) || this.has(id)) {
      return;
    }
    const until = settledBefore(this.clock);
    const missed = this.missed.get(id) ?? new Set<string>();
    messages
      .filter(({ isSystem }) => !isSystem)
      .filter(({ ts }) => compareChatTs(ts, since) > 0 && compareChatTs(ts, until) < 0)
      .forEach(({ externalId, ts }) => missed.add(`${externalId} ${ts}`));
    this.missed.set(id, missed);
    if (this.has(id)) {
      this.announce(id);
    }
  }

  forget(id: ChatConnectionId): void {
    this.listeningSince.delete(id);
    this.missed.delete(id);
    this.heardFrom.delete(id);
  }

  clear(): void {
    this.listeningSince.clear();
    this.missed.clear();
    this.heardFrom.clear();
  }
}
