import type { ChatEvent } from '@relay/shared/domain';
import type { EventHub } from '../events/event-hub';

const MAX_BUFFERED = 500;
const RESET: ChatEvent = { type: 'reset' };

class ChatEventBuffer {
  private readonly pending = new Map<string, ChatEvent>();

  constructor(private readonly maxBuffered: number) {}

  add(event: ChatEvent): void {
    if (event.type === 'reset' || this.pending.size >= this.maxBuffered) {
      this.pending.clear();
      this.pending.set(JSON.stringify(RESET), RESET);
      return;
    }
    this.pending.set(JSON.stringify(event), event);
  }

  take(): ChatEvent | null {
    const next = this.pending.entries().next();
    if (next.done === true) {
      return null;
    }
    const [key, event] = next.value;
    this.pending.delete(key);
    return event;
  }
}

export async function* streamChatEvents(
  hub: EventHub<ChatEvent>,
  signal: AbortSignal,
  maxBuffered = MAX_BUFFERED,
): AsyncGenerator<ChatEvent> {
  const buffer = new ChatEventBuffer(maxBuffered);
  let wake: (() => void) | null = null;
  const notify = () => {
    const resolve = wake;
    wake = null;
    resolve?.();
  };
  const unsubscribe = hub.subscribe((event) => {
    buffer.add(event);
    notify();
  });
  signal.addEventListener('abort', notify, { once: true });
  try {
    while (!signal.aborted) {
      const next = buffer.take();
      if (next !== null) {
        yield next;
        continue;
      }
      await new Promise<void>((resolve) => {
        wake = resolve;
      });
    }
  } finally {
    unsubscribe();
    signal.removeEventListener('abort', notify);
  }
}
