import { afterEach, describe, expect, it, vi } from 'vitest';
import { systemTimers } from '../../src/platform/system-timers';

describe('systemTimers', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('runs the callback after the delay', async () => {
    const fired = new Promise<string>((resolve) => {
      systemTimers.after(5, () => {
        resolve('fired');
      });
    });

    expect(await fired).toBe('fired');
  });

  it('works on runtimes whose timer handles are plain numbers', () => {
    const cleared: unknown[] = [];
    vi.stubGlobal('setTimeout', () => 42);
    vi.stubGlobal('clearTimeout', (handle: unknown) => {
      cleared.push(handle);
    });

    systemTimers.after(1_000, () => undefined).cancel();

    expect(cleared).toEqual([42]);
  });
});
