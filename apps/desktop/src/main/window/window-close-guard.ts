import { EventHub, type Timers } from '@relay/local-runtime';
import type { WindowClosing } from '@relay/shared/ipc';

export interface CloseEvent {
  preventDefault(): void;
}

export interface ClosableWindow {
  isDestroyed(): boolean;
  close(): void;
  on(event: 'close', listener: (event: CloseEvent) => void): unknown;
}

export interface WindowCloseGuardOptions {
  readonly timers: Timers;
  readonly deadlineMs: number;
  readonly quit: () => void;
  readonly onTimeout: () => void;
}

type Stage = 'open' | 'saving' | 'saved';

export class WindowCloseGuard {
  readonly requests = new EventHub<WindowClosing>();
  private readonly pending = new Map<number, () => void>();
  private sequence = 0;
  private quitting = false;

  constructor(private readonly options: WindowCloseGuardOptions) {}

  quitRequested(): void {
    this.quitting = true;
  }

  saved(request: number): void {
    this.pending.get(request)?.();
  }

  watch(window: ClosableWindow): void {
    let stage: Stage = 'open';
    window.on('close', (event) => {
      if (stage === 'saved' || this.requests.listenerCount === 0) {
        return;
      }
      event.preventDefault();
      if (stage === 'saving') {
        return;
      }
      stage = 'saving';
      void this.saveWork().then(() => {
        stage = 'saved';
        this.finish(window);
      });
    });
  }

  private finish(window: ClosableWindow): void {
    if (this.quitting) {
      this.options.quit();
      return;
    }
    if (!window.isDestroyed()) {
      window.close();
    }
  }

  private saveWork(): Promise<void> {
    this.sequence += 1;
    const request = this.sequence;
    return new Promise((resolve) => {
      const settle = () => {
        deadline.cancel();
        this.pending.delete(request);
        resolve();
      };
      const deadline = this.options.timers.after(this.options.deadlineMs, () => {
        this.options.onTimeout();
        settle();
      });
      this.pending.set(request, settle);
      this.requests.publish({ request });
    });
  }
}
