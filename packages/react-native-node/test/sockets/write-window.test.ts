import { describe, expect, it } from 'vitest';
import { WriteWindow } from '../../src/sockets/write-window';

describe('WriteWindow', () => {
  it('ignores an acknowledgement larger than the reserved credit', () => {
    const window = new WriteWindow(100);
    window.reserve(60);

    window.acknowledge(80);

    expect(window.inFlight).toBe(60);
    expect(window.reserve(50)).toBe(false);
    expect(window.reserve(40)).toBe(true);
  });

  it('resumes waiters in order once their credit fits', () => {
    const window = new WriteWindow(100);
    const resumed: string[] = [];
    window.reserve(100);
    window.whenFree(30, () => {
      resumed.push('first');
      window.reserve(30);
    });
    window.whenFree(10, () => {
      resumed.push('second');
      window.reserve(10);
    });

    window.acknowledge(20);
    expect(resumed).toEqual([]);
    window.acknowledge(20);

    expect(resumed).toEqual(['first', 'second']);
    expect(window.inFlight).toBe(100);
  });
});
