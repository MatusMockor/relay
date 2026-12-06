import { DeferredQueue } from '@relay/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

describe('DeferredQueue pause', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('holds a commit while paused and runs it after the rest of its window', async () => {
    const queue = new DeferredQueue();
    const commits: string[] = [];
    queue.enqueue(5_000, () => {
      commits.push('send');
      return Promise.resolve();
    });

    await vi.advanceTimersByTimeAsync(2_000);
    queue.pause();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(commits).toEqual([]);

    queue.resume();
    await vi.advanceTimersByTimeAsync(2_999);
    expect(commits).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(commits).toEqual(['send']);
  });

  it('flushes paused commits', async () => {
    const queue = new DeferredQueue();
    const commits: string[] = [];
    queue.enqueue(5_000, () => {
      commits.push('send');
      return Promise.resolve();
    });
    queue.pause();

    await queue.flushAll();
    queue.resume();
    await vi.advanceTimersByTimeAsync(10_000);

    expect(commits).toEqual(['send']);
  });

  it('cancels a paused commit', async () => {
    const queue = new DeferredQueue();
    const commits: string[] = [];
    const pending = queue.enqueue(5_000, () => {
      commits.push('send');
      return Promise.resolve();
    });
    queue.pause();

    expect(pending.cancel()).toBe(true);
    queue.resume();
    await vi.advanceTimersByTimeAsync(10_000);

    expect(commits).toEqual([]);
  });

  it('keeps a commit queued while paused until resume', async () => {
    const queue = new DeferredQueue();
    const commits: string[] = [];
    queue.pause();
    queue.enqueue(1_000, () => {
      commits.push('send');
      return Promise.resolve();
    });

    await vi.advanceTimersByTimeAsync(5_000);
    expect(commits).toEqual([]);
    queue.resume();
    await vi.advanceTimersByTimeAsync(1_000);

    expect(commits).toEqual(['send']);
  });

  it('measures the rest of the window on an elapsed-time clock', async () => {
    const queue = new DeferredQueue();
    const commits: string[] = [];
    queue.enqueue(5_000, () => {
      commits.push('send');
      return Promise.resolve();
    });

    await vi.advanceTimersByTimeAsync(1_000);
    vi.setSystemTime(Date.now() - 3_600_000);
    queue.pause();
    queue.resume();
    await vi.advanceTimersByTimeAsync(3_999);
    expect(commits).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);

    expect(commits).toEqual(['send']);
  });

  it('keeps the whole window of a commit queued while paused across another pause', async () => {
    const queue = new DeferredQueue();
    const commits: string[] = [];
    queue.pause();
    queue.enqueue(1_000, () => {
      commits.push('send');
      return Promise.resolve();
    });

    await vi.advanceTimersByTimeAsync(5_000);
    queue.resume();
    queue.pause();
    queue.resume();
    await vi.advanceTimersByTimeAsync(999);
    expect(commits).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);

    expect(commits).toEqual(['send']);
  });
});
