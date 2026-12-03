import type { Scheduler } from '../../src';
import { describe, expect, it } from 'vitest';
import { deliverMail, seedAccount } from '../support/fixtures';
import { createTestEngine, USER_ID } from '../support/test-engine';

interface Deferred {
  readonly promise: Promise<void>;
  readonly resolve: () => void;
}

const deferred = (): Deferred => {
  let resolve = (): void => undefined;
  const promise = new Promise<void>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
};

const settleEventLoop = async (): Promise<void> => {
  for (let round = 0; round < 10; round += 1) {
    await new Promise<void>((resolve) => {
      setImmediate(resolve);
    });
  }
};

class GatedScheduler implements Scheduler {
  private readonly gates: Deferred[] = [];
  private readonly arrivals = new Map<number, Deferred>();
  private open = false;

  get yields(): number {
    return this.gates.length;
  }

  yield(): Promise<void> {
    const gate = deferred();
    this.gates.push(gate);
    this.arrivalOf(this.gates.length).resolve();
    if (this.open) {
      gate.resolve();
    }
    return gate.promise;
  }

  arrived(count: number): Promise<void> {
    return this.arrivalOf(count).promise;
  }

  releaseAll(): void {
    this.open = true;
    for (const gate of this.gates) {
      gate.resolve();
    }
  }

  private arrivalOf(count: number): Deferred {
    const existing = this.arrivals.get(count);
    if (existing !== undefined) {
      return existing;
    }
    const created = deferred();
    this.arrivals.set(count, created);
    return created;
  }
}

describe('message fetch yielding', () => {
  it('waits for each scheduler yield before ingesting the next message', async () => {
    const scheduler = new GatedScheduler();
    const engine = createTestEngine({ scheduler });
    const { account, server } = await seedAccount(engine);
    deliverMail(server, 'INBOX', { id: 'm1', subject: 'First' });
    deliverMail(server, 'INBOX', { id: 'm2', subject: 'Second' });
    deliverMail(server, 'INBOX', { id: 'm3', subject: 'Third' });

    const sync = engine.services.sync.syncAccount(USER_ID, account.id);
    await scheduler.arrived(1);
    await settleEventLoop();

    expect(scheduler.yields).toBe(1);
    expect(engine.db.tables.messages.size).toBe(1);

    scheduler.releaseAll();
    const report = await sync;

    expect(report).toMatchObject({ ok: true, newMessages: 3 });
    expect(scheduler.yields).toBe(3);
    expect(engine.db.tables.messages.size).toBe(3);
  });
});
