import { describe, expect, it } from 'vitest';
import { PendingWork } from '../src/runtime/pending-work';
import { deferred } from './discord/support/bridge-harness';

describe('PendingWork', () => {
  it('waits for running work, also when it fails', async () => {
    const pending = new PendingWork();
    const first = deferred();
    pending.track(first.promise);
    pending.track(Promise.reject(new Error('failed')));
    const settled = pending.settle(5_000);
    first.resolve();
    expect(await settled).toBe(0);
  });

  it('gives up after the deadline and counts what is left', async () => {
    const pending = new PendingWork();
    pending.track(deferred().promise);
    expect(await pending.settle(10)).toBe(1);
  });

  it('returns at once without work', async () => {
    expect(await new PendingWork().settle(5_000)).toBe(0);
  });
});
