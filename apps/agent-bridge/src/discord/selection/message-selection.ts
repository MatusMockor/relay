import type { Clock, SourceMessage } from '@relay/agent-launch';

export const SELECTION_TTL_MS = 60 * 60 * 1_000;
export const SELECTION_LIMIT = 20;

export type AddResult = { status: 'added'; count: number } | { status: 'full'; count: number };

interface ChannelSelection {
  messages: readonly SourceMessage[];
  expiresAt: number;
}

const bySnowflake = (left: SourceMessage, right: SourceMessage): number =>
  left.id.length - right.id.length || (left.id < right.id ? -1 : 1);

export const mergeMessages = (
  selected: readonly SourceMessage[],
  target: SourceMessage,
): SourceMessage[] => [...selected.filter(({ id }) => id !== target.id), target].sort(bySnowflake);

export class MessageSelection {
  private readonly channels = new Map<string, ChannelSelection>();

  constructor(private readonly clock: Clock) {}

  add(channelId: string, message: SourceMessage): AddResult {
    const current = this.list(channelId);
    const next = mergeMessages(current, message);
    if (next.length > SELECTION_LIMIT) {
      return { status: 'full', count: current.length };
    }
    this.store(channelId, next, this.clock.now().getTime() + SELECTION_TTL_MS);
    return { status: 'added', count: next.length };
  }

  list(channelId: string): SourceMessage[] {
    this.dropExpired();
    return [...(this.channels.get(channelId)?.messages ?? [])];
  }

  remove(channelId: string, messages: readonly SourceMessage[]): void {
    const selection = this.channels.get(channelId);
    if (selection === undefined) {
      return;
    }
    const removed = new Set(messages.map(({ id }) => id));
    const remaining = selection.messages.filter(({ id }) => !removed.has(id));
    this.store(channelId, remaining, selection.expiresAt);
  }

  clear(channelId: string): void {
    this.channels.delete(channelId);
  }

  private store(channelId: string, messages: SourceMessage[], expiresAt: number): void {
    if (messages.length === 0) {
      this.channels.delete(channelId);
      return;
    }
    this.channels.set(channelId, { messages, expiresAt });
  }

  private dropExpired(): void {
    const now = this.clock.now().getTime();
    for (const [channelId, { expiresAt }] of this.channels) {
      if (expiresAt <= now) {
        this.channels.delete(channelId);
      }
    }
  }
}
