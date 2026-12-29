import { EventHub, type Timers } from '@relay/local-runtime';
import type { WindowClosing } from '@relay/shared/ipc';
import { ownerIdOf } from '../ipc/owner-id';

export interface CloseEvent {
  preventDefault(): void;
}

export interface ClosableWindow {
  readonly webContents: { readonly id: number };
  isDestroyed(): boolean;
  close(): void;
  on(event: 'close', listener: (event: CloseEvent) => void): unknown;
  on(event: 'closed', listener: () => void): unknown;
}

export interface WindowCloseGuardOptions {
  readonly timers: Timers;
  readonly deadlineMs: number;
  readonly quit: () => void;
  readonly onTimeout: () => void;
}

type Stage = 'open' | 'saving' | 'saved';

interface PendingSave {
  readonly request: number;
  readonly settle: () => void;
}

export class WindowCloseGuard {
  private readonly requests = new Map<string, EventHub<WindowClosing>>();
  private readonly pending = new Map<string, PendingSave>();
  private sequence = 0;
  private quitting = false;

  constructor(private readonly options: WindowCloseGuardOptions) {}

  quitRequested(): void {
    this.quitting = true;
  }

  requestsOf(ownerId: string): EventHub<WindowClosing> {
    const known = this.requests.get(ownerId);
    if (known !== undefined) {
      return known;
    }
    const created = new EventHub<WindowClosing>();
    this.requests.set(ownerId, created);
    return created;
  }

  saved(request: number, ownerId: string): void {
    const save = this.pending.get(ownerId);
    if (save?.request === request) {
      save.settle();
    }
  }

  watch(window: ClosableWindow): void {
    const ownerId = ownerIdOf(window.webContents);
    let stage: Stage = 'open';
    window.on('close', (event) => {
      if (stage === 'saved' || this.requestsOf(ownerId).listenerCount === 0) {
        return;
      }
      event.preventDefault();
      if (stage === 'saving') {
        return;
      }
      stage = 'saving';
      void this.saveWork(ownerId).then((last) => {
        stage = 'saved';
        this.finish(window, last);
      });
    });
    window.on('closed', () => {
      this.pending.get(ownerId)?.settle();
      this.requests.delete(ownerId);
    });
  }

  private finish(window: ClosableWindow, last: boolean): void {
    if (!this.quitting) {
      this.close(window);
      return;
    }
    if (last) {
      this.options.quit();
    }
  }

  private close(window: ClosableWindow): void {
    if (!window.isDestroyed()) {
      window.close();
    }
  }

  private saveWork(ownerId: string): Promise<boolean> {
    this.sequence += 1;
    const request = this.sequence;
    return new Promise((resolve) => {
      const settle = () => {
        deadline.cancel();
        this.pending.delete(ownerId);
        resolve(this.pending.size === 0);
      };
      const deadline = this.options.timers.after(this.options.deadlineMs, () => {
        this.options.onTimeout();
        settle();
      });
      this.pending.set(ownerId, { request, settle });
      this.requestsOf(ownerId).publish({ request });
    });
  }
}
