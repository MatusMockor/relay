import {
  type AgentWorkDetail,
  type AgentWorkEvent,
  type AgentWorkRef,
  type ApiErrorBody,
} from '@relay/shared';
import type { AgentWorkClient } from '../agent-work-client';
import { oldestIn } from './assignment';
import { applyEarlierPage, applyWorkEvent, inDoubt, withProblem } from './work-state';
import { type WorkSlot, workSlot } from './work-store';

export const REREAD_TIMEOUT_MS = 20_000;
const CLOSED_TEXT = 'Spojenie so zdrojom sa skončilo.';

type Waiter = (detail: AgentWorkDetail | null) => void;
type Reader = Pick<AgentWorkClient, 'watch' | 'earlier'>;

const clock = (): Date => new Date();

export class WorkWatcher {
  private readonly slot: WorkSlot;
  private readonly waiters = new Set<Waiter>();
  private unsubscribe: (() => void) | null = null;
  private started = false;
  private reading = 0;

  constructor(
    private readonly client: Reader,
    private readonly ref: AgentWorkRef,
    private readonly now: () => Date = clock,
  ) {
    this.slot = workSlot(ref);
  }

  open(): void {
    this.slot.open(this.moment());
  }

  start(): void {
    this.started = true;
    this.open();
    this.subscribe();
  }

  stop(): void {
    this.started = false;
    this.reading += 1;
    this.drop();
    this.settle(null);
    this.slot.close(this.moment());
  }

  restart(): void {
    if (!this.started) {
      return;
    }
    this.drop();
    this.subscribe();
  }

  renew(): void {
    this.slot.update(inDoubt);
    this.restart();
  }

  startOver(): void {
    this.reading += 1;
    this.settle(null);
    this.restart();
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
    const { detail, earlier, fresh } = this.slot.read();
    if (detail?.hasEarlier !== true || !fresh || earlier === 'loading') {
      return;
    }
    const before = oldestIn(detail);
    if (before === undefined) {
      return;
    }
    const { sourceKey } = detail;
    const update = this.updateOfThisReading();
    update((work) => ({ ...work, earlier: 'loading' }));
    this.client.earlier(this.ref, before).then(
      (page) => {
        update((work) => applyEarlierPage(work, { before, sourceKey }, page));
      },
      () => {
        update((work) =>
          work.detail?.sourceKey === sourceKey ? { ...work, earlier: 'failed' } : work,
        );
      },
    );
  };

  private updateOfThisReading(): WorkSlot['update'] {
    const { reading } = this;
    return (change) => {
      if (reading === this.reading) {
        this.slot.update(change);
      }
    };
  }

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
    this.slot.update((work) => applyWorkEvent(work, event, this.moment()));
    if (event.type === 'detail') {
      this.settle(event.detail);
    }
    if (event.type === 'problem') {
      this.settle(null);
    }
  }

  private ended(error: ApiErrorBody | null): void {
    const problem = { code: 'offline', message: error?.message ?? CLOSED_TEXT } as const;
    this.slot.update((work) => withProblem(work, work.problem ?? problem, this.moment()));
    this.settle(null);
  }

  private moment(): string {
    return this.now().toISOString();
  }

  private settle(detail: AgentWorkDetail | null): void {
    [...this.waiters].forEach((waiter) => {
      waiter(detail);
    });
  }
}
