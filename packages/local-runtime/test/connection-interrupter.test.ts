import { AccountIdSchema } from '@relay/shared/domain';
import { describe, expect, it } from 'vitest';
import { AccountSyncScheduler } from '../src/background/account-sync-scheduler';
import { ConnectionInterrupter } from '../src/background/connection-interrupter';
import { PowerAwareLifecycle } from '../src/background/power-aware-lifecycle';
import { ManualTime } from './support/manual-time';
import { createTestLogger } from './support/memory-log-sink';
import { TestPowerEvents } from './support/test-power-events';

const accountA = AccountIdSchema.parse('acc_a');

const stalledConnections = () => {
  const open = new Set<() => void>();
  let started = 0;
  return {
    get started() {
      return started;
    },
    sync: () =>
      new Promise<void>((_resolve, reject) => {
        started += 1;
        open.add(() => {
          reject(new Error('Connection was interrupted'));
        });
      }),
    interrupt: () => {
      const pending = [...open];
      open.clear();
      pending.forEach((drop) => {
        drop();
      });
      return pending.length;
    },
  };
};

describe('ConnectionInterrupter', () => {
  it('lets a suspend finish while a sync is stuck and syncs again after resume', async () => {
    const time = new ManualTime();
    const { logger } = createTestLogger();
    const connections = stalledConnections();
    const scheduler = new AccountSyncScheduler({
      listAccounts: () => Promise.resolve([{ id: accountA, syncIntervalSeconds: 60 }]),
      syncAccount: connections.sync,
      timers: time,
      logger,
    });
    const power = new TestPowerEvents();
    const lifecycle = new PowerAwareLifecycle(
      [scheduler, new ConnectionInterrupter(connections.interrupt, logger)],
      power,
      logger,
    );
    await lifecycle.start();
    await time.advance(0);
    expect(connections.started).toBe(1);

    await lifecycle.pause();
    expect(lifecycle.isRunning).toBe(false);

    await lifecycle.resume();
    await time.advance(0);
    expect(lifecycle.isRunning).toBe(true);
    expect(connections.started).toBe(2);

    await lifecycle.shutdown();
    expect(time.pendingCount).toBe(0);
  });

  it('interrupts connections left over from the suspension when work resumes', async () => {
    const { logger } = createTestLogger();
    const interrupted: number[] = [];
    let open = 0;
    const interrupter = new ConnectionInterrupter(() => {
      interrupted.push(open);
      const count = open;
      open = 0;
      return count;
    }, logger);

    await interrupter.start();
    expect(interrupted).toEqual([]);
    await interrupter.stop();
    open = 2;
    await interrupter.start();

    expect(interrupted).toEqual([0, 2]);
  });
});
