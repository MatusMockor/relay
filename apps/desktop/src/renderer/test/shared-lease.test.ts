import { describe, expect, it } from 'vitest';
import { createSharedLease } from '../src/lib/shared-lease';

const recorder = () => {
  const log: string[] = [];
  const closers: (() => void)[] = [];
  const start = (onClosed: () => void) => {
    log.push('start');
    closers.push(onClosed);
    return () => {
      log.push('stop');
    };
  };
  return { log, closers, start };
};

describe('shared lease', () => {
  it('starts with the first holder and stops with the last one', () => {
    const hold = createSharedLease();
    const { log, start } = recorder();
    const owner = {};

    const first = hold(owner, start);
    const second = hold(owner, start);
    first();
    expect(log).toEqual(['start']);
    second();
    expect(log).toEqual(['start', 'stop']);

    hold(owner, start)();
    expect(log).toEqual(['start', 'stop', 'start', 'stop']);
  });

  it('keeps owners apart', () => {
    const hold = createSharedLease();
    const { log, start } = recorder();

    hold({}, start);
    hold({}, start);
    expect(log).toEqual(['start', 'start']);
  });

  it('starts again for the next holder once the stream closed by itself', () => {
    const hold = createSharedLease();
    const { log, closers, start } = recorder();
    const owner = {};

    const old = hold(owner, start);
    closers[0]?.();
    const fresh = hold(owner, start);
    expect(log).toEqual(['start', 'start']);

    old();
    const shared = hold(owner, start);
    expect(log).toEqual(['start', 'start', 'stop']);
    fresh();
    shared();
    expect(log).toEqual(['start', 'start', 'stop', 'stop']);
  });
});
