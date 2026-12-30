import { describe, expect, it, vi } from 'vitest';
import { DeliveryQueue } from '../src/live/delivery-queue';

describe('DeliveryQueue', () => {
  it('replaces an overflowing backlog with one gap', async () => {
    const delivered: string[] = [];
    let release = (): void => undefined;
    const queue = new DeliveryQueue(() => {
      delivered.push('gap');
    }, 3);
    queue.push(
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    );
    for (const name of ['a', 'b', 'c', 'd', 'e']) {
      queue.push(() => {
        delivered.push(name);
      });
    }

    release();

    await vi.waitFor(() => {
      expect(delivered).toEqual(['gap', 'e']);
    });
  });
});
