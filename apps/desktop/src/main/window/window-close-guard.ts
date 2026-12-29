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
type Answer = 'saved' | 'stay';

interface PendingSave {
  readonly request: number;
  readonly settle: (answer: Answer) => void;
}

export class WindowCloseGuard {
  private readonly requests = new Map<string, EventHub<WindowClosing>>();
  private readonly pending = new Map<string, PendingSave>();
  private readonly waiting = new Set<ClosableWindow>();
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
    this.answer(request, ownerId, 'saved');
  }

  stay(request: number, ownerId: string): void {
    this.answer(request, ownerId, 'stay');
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
      void this.saveWork(ownerId).then((answer) => {
        if (answer === 'stay') {
          stage = 'open';
          this.stopQuitting();
          return;
        }
        stage = 'saved';
        this.finish(window);
      });
    });
    window.on('closed', () => {
      this.pending.get(ownerId)?.settle('saved');
      this.requests.delete(ownerId);
      this.waiting.delete(window);
    });
  }

  private answer(request: number, ownerId: string, answer: Answer): void {
    const save = this.pending.get(ownerId);
    if (save?.request === request) {
      save.settle(answer);
    }
  }

  private finish(window: ClosableWindow): void {
    if (!this.quitting) {
      this.close(window);
      return;
    }
    this.waiting.add(window);
    if (this.pending.size === 0) {
      this.waiting.clear();
      this.options.quit();
    }
  }

  private stopQuitting(): void {
    const saved = [...this.waiting];
    this.quitting = false;
    this.waiting.clear();
    saved.forEach((window) => {
      this.close(window);
    });
  }

  private close(window: ClosableWindow): void {
    if (!window.isDestroyed()) {
      window.close();
    }
  }

  private saveWork(ownerId: string): Promise<Answer> {
    this.sequence += 1;
    const request = this.sequence;
    return new Promise((resolve) => {
      const settle = (answer: Answer) => {
        deadline.cancel();
        this.pending.delete(ownerId);
        resolve(answer);
      };
      const deadline = this.options.timers.after(this.options.deadlineMs, () => {
        this.options.onTimeout();
        settle('saved');
      });
      this.pending.set(ownerId, { request, settle });
      this.requestsOf(ownerId).publish({ request });
    });
  }
}
