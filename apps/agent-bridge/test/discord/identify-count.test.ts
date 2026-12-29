import { setTimeout as sleep } from 'node:timers/promises';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BridgeHarness, TEST_BACKOFF } from './support/bridge-harness';
import { APPLICATION_ID } from './support/interactions';

const LOCKED = new Error('database is locked');
const SPACING_MS = 1_500;
const SLOW_SAVE_MS = 800;
const TIMER_TOLERANCE_MS = 20;

describe('the stored count of new sessions', () => {
  let harness: BridgeHarness;

  beforeEach(() => {
    harness = new BridgeHarness();
  });

  afterEach(() => harness.stop());

  const stored = () => harness.identifyWindows.windows.get(APPLICATION_ID);
  const failures = () => harness.log.filter(({ event }) => event === 'persistence-failed');
  const failedAgain = async (): Promise<void> => {
    const before = failures().length;
    await vi.waitFor(() => {
      expect(failures().length).toBeGreaterThan(before + 2);
    }, 3_000);
  };

  it('is not started again when it cannot be read', async () => {
    const window = { startedAtMs: harness.clock.now().getTime() - 1_000, used: 899 };
    harness.identifyWindows.windows.set(APPLICATION_ID, window);
    harness.identifyWindows.refusal = LOCKED;
    const starting = harness.start();
    await failedAgain();
    expect(harness.discord.upgradeAttempts).toBe(0);
    expect(stored()).toEqual(window);
    expect(failures()[0]).toMatchObject({ step: 'identify-count', failure: { name: 'Error' } });

    harness.identifyWindows.refusal = null;
    await starting;

    expect(harness.discord.identifies).toBe(1);
    expect(stored()).toEqual({ ...window, used: 900 });
  });

  it('holds back a new session until it is saved', async () => {
    await harness.start();
    harness.identifyWindows.refusal = LOCKED;
    harness.discord.invalidateSession();
    await failedAgain();
    expect(harness.discord.identifies).toBe(1);

    harness.identifyWindows.refusal = null;

    await vi.waitFor(() => {
      expect(harness.discord.identifies).toBe(2);
    });
    expect(stored()?.used).toBe(2);
  });

  it('does not hold back a resumed session', async () => {
    await harness.start();
    harness.identifyWindows.refusal = LOCKED;

    harness.discord.dropConnection(1011);

    await vi.waitFor(() => {
      expect(harness.log).toContainEqual({ event: 'gateway-resumed' });
    }, 3_000);
    expect(stored()?.used).toBe(1);
  });

  it('does not keep a stopping service waiting', async () => {
    harness.identifyWindows.refusal = LOCKED;
    await harness.discord.listen();
    const backoff = { ...TEST_BACKOFF, initialMs: 60_000, maximumMs: 60_000 };
    const bridge = harness.bridge({ backoff });
    const starting = bridge.start();
    await vi.waitFor(() => {
      expect(failures()).toHaveLength(1);
    });

    await bridge.stop();
    await starting;

    expect(harness.discord.upgradeAttempts).toBe(0);
  });

  it('is saved before the distance to the next session is measured', async () => {
    harness.identifyWindows.saveGate = sleep(SLOW_SAVE_MS);
    await harness.start({ backoff: { ...TEST_BACKOFF, identifySpacingMs: SPACING_MS } });

    harness.discord.invalidateSession();
    await vi.waitFor(() => {
      expect(harness.discord.identifies).toBe(2);
    }, 5_000);

    const [first = 0, second = 0] = harness.discord.identifiedAt;
    expect(second - first).toBeGreaterThan(SPACING_MS - TIMER_TOLERANCE_MS);
  });
});
