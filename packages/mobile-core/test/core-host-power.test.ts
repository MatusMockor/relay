import { createLocalCore, type LocalCore } from '@relay/local-runtime';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { startCoreHostHarness } from './support/core-host-harness';

describe('core host power state', () => {
  const cleanups: (() => Promise<void>)[] = [];

  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  const harnessWithCore = () => {
    const captured: { core?: LocalCore } = {};
    const harness = startCoreHostHarness({
      createCore: (input) => {
        captured.core = createLocalCore(input);
        return captured.core;
      },
    });
    cleanups.push(() => harness.close());
    return { harness, captured };
  };

  it('keeps background work stopped when the app was suspended during boot', async () => {
    const { harness, captured } = harnessWithCore();

    harness.connection.postPower('suspend');
    await harness.connection.ready;

    expect(captured.core?.background.lifecycle.isRunning).toBe(false);

    harness.connection.postPower('resume');

    await vi.waitFor(() => {
      expect(captured.core?.background.lifecycle.isRunning).toBe(true);
    });
  });

  it('starts background work at boot when the app stayed active', async () => {
    const { harness, captured } = harnessWithCore();

    harness.connection.postPower('resume');
    await harness.connection.ready;

    expect(captured.core?.background.lifecycle.isRunning).toBe(true);
  });
});
