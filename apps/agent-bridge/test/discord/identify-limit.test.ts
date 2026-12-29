import { setTimeout as sleep } from 'node:timers/promises';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BridgeHarness, TEST_BACKOFF } from './support/bridge-harness';
import { APPLICATION_ID } from './support/interactions';

const HOUR_MS = 3_600_000;
const WAITING = 'gateway-identify-wait';
const LONGER_THAN_A_RECONNECT_MS = 900;

describe('the daily limit of new sessions', () => {
  let harness: BridgeHarness;

  beforeEach(() => {
    harness = new BridgeHarness();
  });

  afterEach(() => harness.stop());

  const nowMs = (): number => harness.clock.now().getTime();
  const used = (): number | undefined => harness.identifyWindows.windows.get(APPLICATION_ID)?.used;
  const events = (): string[] => harness.log.map(({ event }) => event);
  const retryDelays = (): number[] =>
    harness.log.flatMap((entry) => (entry.event === 'gateway-retry' ? [entry.delayMs] : []));

  const reconnect = async (lose: () => void): Promise<void> => {
    const { connections } = harness.discord;
    lose();
    await vi.waitFor(() => {
      expect(harness.discord.connections).toBe(connections + 1);
      const last = events().findLast((event) => /^gateway-(ready|resumed|closed)$/.test(event));
      expect(last).not.toBe('gateway-closed');
    }, 3_000);
  };
  const newSession = (): Promise<void> =>
    reconnect(() => {
      harness.discord.invalidateSession();
    });
  const resume = (): Promise<void> =>
    reconnect(() => {
      harness.discord.dropConnection(1011);
    });

  it('waits with the first connection until Discord renews an almost used limit', async () => {
    harness.discord.startLimit = {
      ...harness.discord.startLimit,
      remaining: 100,
      reset_after: 400,
    };
    const starting = harness.start();
    await vi.waitFor(() => {
      expect(harness.log).toContainEqual({
        event: WAITING,
        until: new Date(nowMs() + 400).toISOString(),
      });
    });
    expect(harness.discord.upgradeAttempts).toBe(0);

    harness.discord.startLimit = { ...harness.discord.startLimit, remaining: 1000, reset_after: 0 };
    await starting;

    expect(events()).toContain('gateway-ready');
    expect(harness.discord.identifies).toBe(1);
  });

  it('does not open a new session of a running service above the limit', async () => {
    await harness.start();
    harness.discord.startLimit = {
      ...harness.discord.startLimit,
      remaining: 50,
      reset_after: HOUR_MS,
    };
    harness.discord.invalidateSession();
    await vi.waitFor(() => {
      expect(events()).toContain(WAITING);
    }, 3_000);
    await sleep(LONGER_THAN_A_RECONNECT_MS);

    expect(harness.discord.connections).toBe(1);
    expect(harness.discord.identifies).toBe(1);
  });

  it('trusts its own count of the last day more than the answer of Discord', async () => {
    const startedAtMs = nowMs() - HOUR_MS;
    harness.identifyWindows.windows.set(APPLICATION_ID, { startedAtMs, used: 900 });
    await harness.discord.listen();
    const bridge = harness.bridge();
    const starting = bridge.start();
    await vi.waitFor(() => {
      expect(harness.log).toContainEqual({
        event: WAITING,
        until: new Date(startedAtMs + 24 * HOUR_MS).toISOString(),
      });
    });

    await bridge.stop();
    await starting;
    expect(harness.discord.upgradeAttempts).toBe(0);
  });

  it('starts a new count after a day', async () => {
    const startedAtMs = nowMs() - 24 * HOUR_MS;
    harness.identifyWindows.windows.set(APPLICATION_ID, { startedAtMs, used: 900 });

    await harness.start();

    expect(harness.identifyWindows.windows.get(APPLICATION_ID)).toEqual({
      startedAtMs: nowMs(),
      used: 1,
    });
  });

  it('continues the count after every restart', async () => {
    await harness.discord.listen();
    for (const expected of [1, 2, 3]) {
      const bridge = harness.bridge();
      await bridge.start();
      expect(used()).toBe(expected);
      await bridge.stop();
    }
  });

  it('counts new sessions but not resumed ones', async () => {
    await harness.start();
    await resume();
    expect(harness.discord.resumes).toBe(1);
    expect(used()).toBe(1);

    await newSession();
    expect(harness.discord.identifies).toBe(2);
    expect(used()).toBe(2);
  });

  it('slows down when sessions open but do not last', async () => {
    await harness.start();
    await newSession();
    await newSession();
    await newSession();

    expect(retryDelays()).toEqual([5, 10]);
  });

  it('forgets earlier failures after a connection that lasted', async () => {
    await harness.start({ backoff: { ...TEST_BACKOFF, stableAfterMs: 0 } });
    await newSession();
    await newSession();
    await newSession();

    expect(retryDelays()).toEqual([]);
  });

  it('does not slow a new session down because of failed resumes', async () => {
    await harness.start();
    await resume();
    await resume();
    expect(retryDelays()).toEqual([5]);

    await newSession();
    expect(retryDelays()).toEqual([5]);
  });

  it('keeps the distance between two new sessions', async () => {
    await harness.start({ backoff: { ...TEST_BACKOFF, identifySpacingMs: 1_200 } });
    const startedAt = performance.now();
    await newSession();

    expect(performance.now() - startedAt).toBeGreaterThan(1_100);
  });

  it('reconnects by its own count when the limit cannot be read', async () => {
    await harness.start();
    harness.discord.override = ({ path }) =>
      path === '/gateway/bot' ? { status: 500, body: {} } : null;

    await newSession();

    expect(used()).toBe(2);
  });

  it('connects and reports it when the count cannot be read or saved', async () => {
    await harness.start({
      identifyWindows: {
        find: () => Promise.reject(new Error('locked')),
        save: () => Promise.reject(new Error('locked')),
      },
    });

    expect(harness.discord.identifies).toBe(1);
    const failures = harness.log.filter(({ event }) => event === 'persistence-failed');
    expect(failures).toMatchObject([{ step: 'identify-count' }, { step: 'identify-count' }]);
  });
});
