import type { IpcStreamHandlers } from '@relay/shared';

export const EVENT_RETRY_DELAYS_MS: readonly number[] = [250, 1_000, 5_000, 15_000];

type Listener = () => void;

export interface EventStream<Event> {
  open(handlers: IpcStreamHandlers<Event>): () => void;
  canReopen(): boolean;
}

export class LocalEventFeed<Event> {
  private stopStream: () => void = () => undefined;
  private retry: ReturnType<typeof setTimeout> | null = null;
  private failures = 0;
  private disposed = false;
  private readonly reconnectListeners = new Set<Listener>();

  constructor(
    private readonly stream: EventStream<Event>,
    private readonly onEvent: (event: Event) => void,
    private readonly retryDelaysMs: readonly number[] = EVENT_RETRY_DELAYS_MS,
  ) {}

  start(): void {
    this.open();
  }

  onReconnected(listener: Listener): () => void {
    this.reconnectListeners.add(listener);
    return () => {
      this.reconnectListeners.delete(listener);
    };
  }

  dispose(): void {
    this.disposed = true;
    if (this.retry !== null) {
      clearTimeout(this.retry);
      this.retry = null;
    }
    this.stopStream();
    this.reconnectListeners.clear();
  }

  private open(): boolean {
    const subscription = { closed: false };
    const lost = (): void => {
      if (subscription.closed) {
        return;
      }
      subscription.closed = true;
      this.scheduleRetry();
    };
    this.stopStream = this.stream.open({
      onEvent: (event) => {
        this.failures = 0;
        this.onEvent(event);
      },
      onEnd: lost,
      onError: lost,
    });
    return !subscription.closed;
  }

  private canResubscribe(): boolean {
    return !this.disposed && this.stream.canReopen();
  }

  private scheduleRetry(): void {
    if (!this.canResubscribe() || this.retry !== null) {
      return;
    }
    const delay = this.retryDelaysMs[Math.min(this.failures, this.retryDelaysMs.length - 1)] ?? 0;
    this.failures += 1;
    this.retry = setTimeout(() => {
      this.retry = null;
      this.reopen();
    }, delay);
  }

  private reopen(): void {
    if (!this.canResubscribe() || !this.open()) {
      return;
    }
    [...this.reconnectListeners].forEach((listener) => {
      listener();
    });
  }
}
