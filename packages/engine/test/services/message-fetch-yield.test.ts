import type { Scheduler } from '../../src';
import { describe, expect, it } from 'vitest';
import { deliverMail, seedAccount } from '../support/fixtures';
import { createTestEngine, USER_ID } from '../support/test-engine';

class CountingScheduler implements Scheduler {
  count = 0;

  yield(): Promise<void> {
    this.count += 1;
    return Promise.resolve();
  }
}

describe('message fetch yielding', () => {
  it('yields to the scheduler once after each ingested message', async () => {
    const scheduler = new CountingScheduler();
    const engine = createTestEngine({ scheduler });
    const { account, server } = await seedAccount(engine);
    deliverMail(server, 'INBOX', { id: 'm1', subject: 'First' });
    deliverMail(server, 'INBOX', { id: 'm2', subject: 'Second' });
    deliverMail(server, 'INBOX', { id: 'm3', subject: 'Third' });

    const report = await engine.services.sync.syncAccount(USER_ID, account.id);

    expect(report).toMatchObject({ ok: true, newMessages: 3 });
    expect(scheduler.count).toBe(3);
    expect(engine.db.tables.messages.size).toBe(3);
  });
});
