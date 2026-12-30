import { randomBytes } from 'node:crypto';
import type { Clock, SourceMessage } from '@relay/agent-launch';

export const SELECTION_TTL_MS = 60 * 60 * 1_000;
export const SELECTION_LIMIT = 20;

const SELECTION_ID_BYTES = 12;

export interface SelectionVersion {
  id: string;
  revision: number;
}

export interface SelectionState extends SelectionVersion {
  count: number;
}

export interface AddResult {
  status: 'added' | 'full';
  selection: SelectionState;
}

export type ClearResult =
  | { status: 'cleared' }
  | { status: 'empty' }
  | { status: 'changed'; selection: SelectionState };

export type Undo = () => void;

export interface Undoable<Result> {
  result: Result;
  undo: Undo;
}

interface ChannelSelection extends SelectionVersion {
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

const emptySelection = (): ChannelSelection => ({
  id: randomBytes(SELECTION_ID_BYTES).toString('base64url'),
  revision: 0,
  messages: [],
  expiresAt: 0,
});

const stateOf = ({ id, revision, messages }: ChannelSelection): SelectionState => ({
  id,
  revision,
  count: messages.length,
});

export class MessageSelection {
  private readonly channels = new Map<string, ChannelSelection>();

  constructor(private readonly clock: Clock) {}

  add(channelId: string, message: SourceMessage): Undoable<AddResult> {
    const previous = this.current(channelId);
    const messages = mergeMessages(previous.messages, message);
    if (messages.length > SELECTION_LIMIT) {
      return { result: { status: 'full', selection: stateOf(previous) }, undo: nothingToUndo };
    }
    const added: ChannelSelection = {
      id: previous.id,
      revision: previous.revision + 1,
      messages,
      expiresAt: this.clock.now().getTime() + SELECTION_TTL_MS,
    };
    this.store(channelId, added);
    return {
      result: { status: 'added', selection: stateOf(added) },
      undo: () => {
        if (this.channels.get(channelId) === added) {
          this.store(channelId, previous);
          return;
        }
        this.remove(channelId, [message]);
      },
    };
  }

  list(channelId: string): SourceMessage[] {
    return [...this.current(channelId).messages];
  }

  remove(channelId: string, messages: readonly SourceMessage[]): Undo {
    const selection = this.current(channelId);
    const remaining = selection.messages.filter((message) => !messages.includes(message));
    if (remaining.length === selection.messages.length) {
      return nothingToUndo;
    }
    const revision = selection.revision + 1;
    this.store(channelId, { ...selection, revision, messages: remaining });
    return () => {
      this.store(channelId, selection);
    };
  }

  clear(channelId: string, { id, revision }: SelectionVersion): Undoable<ClearResult> {
    const selection = this.current(channelId);
    if (selection.messages.length === 0) {
      return { result: { status: 'empty' }, undo: nothingToUndo };
    }
    if (selection.id !== id || selection.revision !== revision) {
      const result: ClearResult = { status: 'changed', selection: stateOf(selection) };
      return { result, undo: nothingToUndo };
    }
    this.channels.delete(channelId);
    return {
      result: { status: 'cleared' },
      undo: () => {
        this.store(channelId, selection);
      },
    };
  }

  private current(channelId: string): ChannelSelection {
    this.dropExpired();
    return this.channels.get(channelId) ?? emptySelection();
  }

  private store(channelId: string, selection: ChannelSelection): void {
    if (selection.messages.length === 0) {
      this.channels.delete(channelId);
      return;
    }
    this.channels.set(channelId, selection);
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
