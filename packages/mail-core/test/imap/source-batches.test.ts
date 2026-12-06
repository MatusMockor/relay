import { describe, expect, it } from 'vitest';
import { sourceBatches } from '../../src';

describe('sourceBatches', () => {
  it('groups sources up to the batch budget', () => {
    const sizes = [
      { uid: 1, size: 400_000 },
      { uid: 2, size: 400_000 },
      { uid: 3, size: 300_000 },
      { uid: 4, size: 900_000 },
    ];

    expect(sourceBatches(sizes, 1_000_000)).toEqual([[1, 2], [3], [4]]);
  });

  it('keeps a single message over the budget in its own group', () => {
    const sizes = [
      { uid: 1, size: 100 },
      { uid: 2, size: 5_000_000 },
      { uid: 3, size: 100 },
    ];

    expect(sourceBatches(sizes, 1_000_000)).toEqual([[1], [2], [3]]);
  });

  it('keeps UID order', () => {
    const sizes = [
      { uid: 9, size: 10 },
      { uid: 3, size: 10 },
      { uid: 5, size: 10 },
    ];

    expect(sourceBatches(sizes, 15)).toEqual([[3], [5], [9]]);
    expect(sourceBatches([], 15)).toEqual([]);
  });
});
