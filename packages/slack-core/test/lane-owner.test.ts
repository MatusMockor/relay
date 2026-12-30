import { describe, expect, it } from 'vitest';
import { laneOwnerOf } from '../src/api/lane-owner';

describe('rate limit lane owner', () => {
  it('tells tokens apart without carrying any part of them', () => {
    const owner = laneOwnerOf('xoxp-test-1');

    expect(owner).toBe(laneOwnerOf('xoxp-test-1'));
    expect(owner).not.toBe(laneOwnerOf('xoxp-test-2'));
    expect(owner).toMatch(/^[0-9a-f]{64}$/);
  });
});
