import { afterEach, describe, expect, it, vi } from 'vitest';
import { installWorkerGlobals, type NativeRandom } from '../../src';
import process from '../../src/shims/process';

interface WorkerGlobals {
  TextDecoder: typeof TextDecoder;
  setInterval: (callback: () => void, delay: number) => number;
  clearInterval: (id: number) => void;
  setImmediate: (callback: () => void) => unknown;
  crypto: { getRandomValues: <View extends ArrayBufferView>(view: View) => View };
}

const zeroRandom: NativeRandom = (target, byteOffset, byteLength) => {
  new Uint8Array(target, byteOffset, byteLength).fill(0);
};

const installInto = (log: (level: string, line: string) => void, seed: object = {}) => {
  installWorkerGlobals({ getRandomValues: zeroRandom, log }, seed);
  return seed as WorkerGlobals;
};

const brokenCallback = (): void => {
  JSON.parse('{');
};

const errorNameOf = (action: () => unknown): string | null => {
  try {
    action();
    return null;
  } catch (error) {
    return error instanceof Error ? error.name : null;
  }
};

const ALL_BYTES = Uint8Array.from({ length: 256 }, (_value, index) => index);

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('worker TextDecoder single-byte labels', () => {
  it.each(['latin1', 'ISO-8859-1', 'iso8859-1', 'l1', 'us-ascii', 'cp1252', 'windows-1252'])(
    'decodes %s as windows-1252 like the web',
    (label) => {
      const worker = installInto(vi.fn());
      const decoder = new worker.TextDecoder(label);

      expect(decoder.encoding).toBe('windows-1252');
      expect(decoder.decode(ALL_BYTES)).toBe(new TextDecoder('windows-1252').decode(ALL_BYTES));
      expect(decoder.decode(new Uint8Array([0x80, 0x93, 0x94, 0x9f]))).toBe('€“”Ÿ');
    },
  );
});

describe('worker crypto without BigInt typed arrays', () => {
  it('still rejects non-integer views with TypeMismatchError', async () => {
    vi.stubGlobal('BigInt64Array', undefined);
    vi.stubGlobal('BigUint64Array', undefined);
    vi.resetModules();
    const { secureRandomValues } = await import('../../src/globals/secure-random');
    const randomValues = secureRandomValues(zeroRandom);

    expect(randomValues(new Int32Array(2))).toHaveLength(2);
    expect(errorNameOf(() => randomValues(new Float32Array(2)))).toBe('TypeMismatchError');
  });
});

describe('worker callbacks that throw', () => {
  it('logs a throwing interval tick and keeps the interval running', () => {
    vi.useFakeTimers();
    const log = vi.fn();
    const worker = installInto(log, {
      setTimeout: globalThis.setTimeout,
      clearTimeout: globalThis.clearTimeout,
    });
    const ticks: string[] = [];
    const id = worker.setInterval(() => {
      ticks.push('tick');
      brokenCallback();
    }, 10);

    vi.advanceTimersByTime(25);
    worker.clearInterval(id);

    expect(ticks).toEqual(['tick', 'tick']);
    expect(log).toHaveBeenCalledTimes(2);
    expect(log).toHaveBeenCalledWith('error', expect.stringContaining('SyntaxError'));
  });

  it('logs a throwing immediate callback', () => {
    vi.useFakeTimers();
    const log = vi.fn();
    const worker = installInto(log, {
      setTimeout: globalThis.setTimeout,
      clearTimeout: globalThis.clearTimeout,
    });

    worker.setImmediate(brokenCallback);
    vi.advanceTimersByTime(1);

    expect(log).toHaveBeenCalledWith('error', expect.stringContaining('SyntaxError'));
  });

  it('logs a throwing nextTick callback and runs the next one', async () => {
    const log = vi.fn();
    installInto(log);
    const order: string[] = [];

    process.nextTick(brokenCallback);
    process.nextTick(() => order.push('after'));
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(order).toEqual(['after']);
    expect(log).toHaveBeenCalledWith('error', expect.stringContaining('SyntaxError'));
  });
});
