import type { Clock, SourceMessage } from '@relay/agent-launch';

export const SELECTION_TTL_MS = 60 * 60 * 1_000;
export const SELECTION_LIMIT = 20;

export interface AddResult {
  status: 'added' | 'full';
  count: number;
}

export type Undo = () => void;

interface ChannelSelection {
  messages: readonly SourceMessage[];
  expiresAt: number;
}

const nothingToUndo: Undo = () => undefined;

const bySnowflake = (left: SourceMessage, right: SourceMessage): number =>
  left.id.length - right.id.length || (left.id < right.id ? -1 : 1);

export const mergeMessages = (
  selected: readonly SourceMessage[],
  target: SourceMessage,
): SourceMessage[] => [...selected.filter(({ id }) => id !== target.id), target].sort(bySnowflake);

export class MessageSelection {
  private readonly channels = new Map<string, ChannelSelection>();

  constructor(private readonly clock: Clock) {}

  add(channelId: string, message: SourceMessage): { result: AddResult; undo: Undo } {
    const current = this.list(channelId);
    const next = mergeMessages(current, message);
    if (next.length > SELECTION_LIMIT) {
      return { result: { status: 'full', count: current.length }, undo: nothingToUndo };
    }
    const replaced = current.filter(({ id }) => id === message.id);
    this.store(channelId, next, this.clock.now().getTime() + SELECTION_TTL_MS);
    return {
      result: { status: 'added', count: next.length },
      undo: () => {
        if (!this.list(channelId).includes(message)) {
          return;
        }
        this.remove(channelId, [message]);
        this.restore(channelId, replaced);
      },
    };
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
    const remaining = selection.messages.filter((message) => !messages.includes(message));
    this.store(channelId, remaining, selection.expiresAt);
  }

  clear(channelId: string): Undo {
    const cleared = this.list(channelId);
    this.channels.delete(channelId);
    return () => {
      this.restore(channelId, cleared);
    };
  }

  private restore(channelId: string, messages: readonly SourceMessage[]): void {
    const current = this.list(channelId);
    const known = new Set(current.map(({ id }) => id));
    const missing = messages.filter(({ id }) => !known.has(id));
    this.store(
      channelId,
      [...current, ...missing].sort(bySnowflake),
      this.clock.now().getTime() + SELECTION_TTL_MS,
    );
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
