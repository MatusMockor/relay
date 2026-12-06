import type { FetchMessageObject } from 'imapflow';
import { describe, expect, it } from 'vitest';
import { fetchedBytes } from '../../src';

const countingBuffer = (bytes: number, calls: { count: number }): Buffer => {
  const buffer = Buffer.alloc(bytes, 'x');
  Object.defineProperty(buffer, 'toJSON', {
    value: () => {
      calls.count += 1;
      return [];
    },
  });
  return buffer;
};

describe('fetchedBytes', () => {
  it('counts payload buffers by length without serializing them', () => {
    const calls = { count: 0 };
    const source = countingBuffer(1_000_000, calls);
    const headers = countingBuffer(40, calls);
    const part = countingBuffer(500, calls);
    const message: FetchMessageObject = {
      seq: 1,
      uid: 5,
      source,
      headers,
      bodyParts: new Map([['2', part]]),
      flags: new Set(['\\Seen']),
      modseq: 7n,
    };
    const metadata = JSON.stringify({ seq: 1, uid: 5, flags: ['\\Seen'], modseq: '7' });

    const bytes = fetchedBytes(message);

    expect(bytes).toBe(1_000_000 + 40 + 500 + Buffer.byteLength(metadata));
    expect(calls.count).toBe(0);
  });
});
