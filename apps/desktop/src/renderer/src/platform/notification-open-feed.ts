import { type NotificationOpened, NotificationOpenedSchema, type RelayBridge } from '@relay/shared';

export type NotificationOpenListener = (target: NotificationOpened) => void;

export class NotificationOpenFeed {
  private readonly listeners = new Set<NotificationOpenListener>();
  private pending: NotificationOpened | null = null;
  private connected = false;

  constructor(private readonly bridge: RelayBridge) {}

  subscribe(listener: NotificationOpenListener): () => void {
    this.connect();
    this.listeners.add(listener);
    this.flushTo(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private connect(): void {
    if (this.connected) {
      return;
    }
    this.connected = true;
    const disconnect = () => {
      this.connected = false;
    };
    this.bridge.subscribe('app.notification.opened', {
      onEvent: (event) => {
        const parsed = NotificationOpenedSchema.safeParse(event);
        if (!parsed.success) {
          return;
        }
        this.deliver(parsed.data);
      },
      onEnd: disconnect,
      onError: disconnect,
    });
  }

  private deliver(target: NotificationOpened): void {
    if (this.listeners.size === 0) {
      this.pending = target;
      return;
    }
    [...this.listeners].forEach((listener) => {
      listener(target);
    });
  }

  private flushTo(listener: NotificationOpenListener): void {
    const pending = this.pending;
    if (pending === null) {
      return;
    }
    this.pending = null;
    listener(pending);
  }
}
