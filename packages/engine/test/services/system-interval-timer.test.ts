import { afterEach, describe, expect, it, vi } from 'vitest';
import { systemIntervalTimer } from '../../src/services/shared/system-interval-timer';

const PLAIN_HANDLE = 42;

describe('systemIntervalTimer', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('runs on a platform whose interval handles are plain numbers', () => {
    const cleared: unknown[] = [];
    vi.stubGlobal('setInterval', () => PLAIN_HANDLE);
    vi.stubGlobal('clearInterval', (handle: unknown) => {
      cleared.push(handle);
    });

    const stop = systemIntervalTimer.repeat(10, () => Promise.resolve());
    stop();

    expect(cleared).toEqual([PLAIN_HANDLE]);
  });

  it('runs the task on every interval with a real timer', async () => {
    const ticks: number[] = [];
    const stop = systemIntervalTimer.repeat(5, () => {
      ticks.push(ticks.length);
      return Promise.resolve();
    });

    await vi.waitFor(() => {
      expect(ticks.length).toBeGreaterThanOrEqual(2);
    });
    stop();
  });
});
