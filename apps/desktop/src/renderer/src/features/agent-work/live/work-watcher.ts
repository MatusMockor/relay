import {
  type AgentWorkDetail,
  type AgentWorkEvent,
  type AgentWorkRef,
  type ApiErrorBody,
} from '@relay/shared';
import type { AgentWorkClient } from '../agent-work-client';
import { oldestIn } from './assignment';
import { applyEarlierPage, applyWorkEvent } from './work-state';
import { type WorkSlot, workSlot } from './work-store';

export const REREAD_TIMEOUT_MS = 20_000;
const CLOSED_TEXT = 'Spojenie so zdrojom sa skončilo.';

type Waiter = (detail: AgentWorkDetail | null) => void;
type Reader = Pick<AgentWorkClient, 'watch' | 'earlier'>;

export class WorkWatcher {
  private readonly slot: WorkSlot;
  private readonly waiters = new Set<Waiter>();
  private unsubscribe: (() => void) | null = null;
  private started = false;

  constructor(
    private readonly client: Reader,
    private readonly ref: AgentWorkRef,
  ) {
    this.slot = workSlot(ref);
  }

  start(): void {
    this.started = true;
    this.slot.open();
    this.subscribe();
  }

  stop(): void {
    this.started = false;
    this.drop();
    this.settle(null);
    this.slot.close();
  }

  restart(): void {
    if (!this.started) {
      return;
    }
    this.drop();
    this.subscribe();
  }

  reread(): Promise<AgentWorkDetail | null> {
    if (!this.started) {
      return Promise.resolve(null);
    }
    return new Promise((resolve) => {
      const waiter: Waiter = (detail) => {
        window.clearTimeout(timer);
        this.waiters.delete(waiter);
        resolve(detail);
      };
      const timer = window.setTimeout(() => {
        waiter(null);
      }, REREAD_TIMEOUT_MS);
      this.waiters.add(waiter);
      this.restart();
    });
  }

  readonly loadEarlier = (): void => {
    const { detail, earlier } = this.slot.read();
    const before = detail === null ? undefined : oldestIn(detail);
    if (before === undefined || detail?.hasEarlier !== true || earlier === 'loading') {
      return;
    }
    this.slot.update((work) => ({ ...work, earlier: 'loading' }));
    this.client.earlier(this.ref, before).then(
      (page) => {
        this.slot.update((work) => applyEarlierPage(work, before, page));
      },
      () => {
        this.slot.update((work) => ({ ...work, earlier: 'failed' }));
      },
    );
  };

  private subscribe(): void {
    let live = true;
    const close = this.client.watch(
      this.ref,
      (event) => {
        if (live) {
          this.receive(event);
        }
      },
      (error) => {
        if (live) {
          live = false;
          this.ended(error);
        }
      },
    );
    this.unsubscribe = () => {
      live = false;
      close();
    };
  }

  private drop(): void {
    this.unsubscribe?.();
    this.unsubscribe = null;
  }

  private receive(event: AgentWorkEvent): void {
    this.slot.update((work) => applyWorkEvent(work, event));
    if (event.type === 'detail') {
      this.settle(event.detail);
    }
    if (event.type === 'problem') {
      this.settle(null);
    }
  }

  private ended(error: ApiErrorBody | null): void {
    this.slot.update((work) => ({
      ...work,
      problem: work.problem ?? { code: 'offline', message: error?.message ?? CLOSED_TEXT },
    }));
    this.settle(null);
  }

  private settle(detail: AgentWorkDetail | null): void {
    [...this.waiters].forEach((waiter) => {
      waiter(detail);
    });
  }
}
