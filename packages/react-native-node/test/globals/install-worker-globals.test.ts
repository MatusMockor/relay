import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPunycodeDomainToAscii } from '../../../mail-core/src/parser/punycode-domain-to-ascii';
import { createUrlDomainToAscii } from '../../../mail-core/src/parser/url-domain-to-ascii';
import { installWorkerGlobals, type NativeRandom } from '../../src';
import { Buffer } from '../../src/shims/buffer';
import process from '../../src/shims/process';
import { bundleInputs } from '../support/bundle-graph';

interface WorkerGlobals {
  URL: typeof URL;
  URLSearchParams: typeof URLSearchParams;
  EventTarget: typeof EventTarget;
  Event: typeof Event;
  structuredClone: typeof structuredClone;
  atob: typeof atob;
  btoa: typeof btoa;
  TextEncoder: typeof TextEncoder;
  TextDecoder: typeof TextDecoder;
  Buffer: typeof Buffer;
  process: typeof process;
  crypto: {
    getRandomValues: <View extends ArrayBufferView>(view: View) => View;
    randomUUID: () => string;
  };
  setInterval: (callback: () => void, delay: number) => number;
  clearInterval: (id: number) => void;
  setImmediate: (callback: (value: string) => void, value: string) => unknown;
}

const ENTRY = fileURLToPath(
  new URL('../../src/globals/install-worker-globals.ts', import.meta.url),
);

const countingRandom = (): NativeRandom =>
  vi.fn<NativeRandom>((target, byteOffset, byteLength) => {
    new Uint8Array(target, byteOffset, byteLength).forEach((_byte, index, bytes) => {
      bytes[index] = index + 1;
    });
  });

const installInto = (native: Parameters<typeof installWorkerGlobals>[0], seed: object = {}) => {
  installWorkerGlobals(native, seed);
  return seed as WorkerGlobals;
};

const errorNameOf = (action: () => unknown): string | null => {
  try {
    action();
    return null;
  } catch (error) {
    return error instanceof Error ? error.name : null;
  }
};

afterEach(() => {
  vi.useRealTimers();
});

describe('installWorkerGlobals', () => {
  it('fills getRandomValues from the native source', () => {
    const native = countingRandom();
    const worker = installInto({ getRandomValues: native });
    const bytes = new Uint8Array(16);

    const filled = worker.crypto.getRandomValues(bytes.subarray(4, 12));

    expect(native).toHaveBeenCalledWith(bytes.buffer, 4, 8);
    expect([...bytes]).toEqual([0, 0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 0, 0, 0, 0]);
    expect(filled.buffer).toBe(bytes.buffer);
  });

  it('creates random UUIDs from the native source', () => {
    const worker = installInto({ getRandomValues: countingRandom() });

    expect(worker.crypto.randomUUID()).toBe('01020304-0506-4708-890a-0b0c0d0e0f10');
  });

  it('refuses to produce random values without a native source', () => {
    const log = vi.fn();
    const worker = installInto({ getRandomValues: undefined, log });

    expect(() => worker.crypto.getRandomValues(new Uint8Array(4))).toThrow(
      'Secure random source is not available',
    );
    expect(() => worker.crypto.randomUUID()).toThrow('Secure random source is not available');
    expect(log).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith('error', 'Secure random source is not available');
  });

  it('rejects requests over 65536 bytes', () => {
    const native = countingRandom();
    const worker = installInto({ getRandomValues: native });

    expect(errorNameOf(() => worker.crypto.getRandomValues(new Uint8Array(65_537)))).toBe(
      'QuotaExceededError',
    );
    expect(native).not.toHaveBeenCalled();
    expect(worker.crypto.getRandomValues(new Uint8Array(65_536))).toHaveLength(65_536);
  });

  it('rejects views that are not integer arrays', () => {
    const worker = installInto({ getRandomValues: countingRandom() });

    expect(errorNameOf(() => worker.crypto.getRandomValues(new Float32Array(2)))).toBe(
      'TypeMismatchError',
    );
  });

  it('installs URL without whatwg-url', async () => {
    const worker = installInto({ getRandomValues: countingRandom() });
    const inputs = await bundleInputs([ENTRY]);

    expect(new worker.URL('http://bücher.example/a?b=1').hostname).toBe('xn--bcher-kva.example');
    expect(new worker.URL('/x?y=1', 'HTTPS://Mail.Example').href).toBe(
      'https://mail.example/x?y=1',
    );
    expect(new worker.URLSearchParams('a=1&b=2').get('b')).toBe('2');
    expect(inputs.some((input) => input.includes('whatwg-url-without-unicode'))).toBe(true);
    expect(inputs.some((input) => /node_modules[\\/]whatwg-url[\\/]/.test(input))).toBe(false);
  });

  it('gives mail-core a URL whose hostname setter converts IDN domains', () => {
    const worker = installInto({ getRandomValues: countingRandom() });

    expect(createPunycodeDomainToAscii(worker.URL)('bücher.example')).toBe('xn--bcher-kva.example');
    expect(createUrlDomainToAscii(worker.URL)('bücher.example')).toBe('xn--bcher-kva.example');
    expect(createPunycodeDomainToAscii(worker.URL)('bad host.example')).toBe('');
  });

  it('decodes latin1 and utf-8', () => {
    const worker = installInto({ getRandomValues: countingRandom() });
    const utf8 = new worker.TextEncoder().encode('Žltý kôň');

    expect(new worker.TextDecoder().decode(utf8)).toBe('Žltý kôň');
    expect(new worker.TextDecoder('utf-8').decode(new Uint8Array([0xef, 0xbb, 0xbf, 0x61]))).toBe(
      'a',
    );
    expect(new worker.TextDecoder('latin1').decode(new Uint8Array([0x63, 0x61, 0x66, 0xe9]))).toBe(
      'café',
    );
    expect(() =>
      new worker.TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array([0xc3])),
    ).toThrow(TypeError);
    expect(() => new worker.TextDecoder('koi8-r')).toThrow(RangeError);
  });

  it('carries split utf-8 sequences across streamed chunks', () => {
    const worker = installInto({ getRandomValues: countingRandom() });
    const decoder = new worker.TextDecoder('utf-8', { fatal: true });
    const bytes = new worker.TextEncoder().encode('\uFEFFkôň 😀!');
    const chunks = [bytes.subarray(0, 1), bytes.subarray(1, 5), bytes.subarray(5, 10)];

    const streamed = chunks.map((chunk) => decoder.decode(chunk, { stream: true }));
    const rest = decoder.decode(bytes.subarray(10));

    expect(streamed.join('') + rest).toBe('kôň 😀!');
    expect(streamed).toEqual(['', 'k', 'ôň ']);
    expect(new worker.TextDecoder().decode(new Uint8Array([0xc3]), { stream: true })).toBe('');
    expect(() => decoder.decode(new Uint8Array([0xf0, 0x9f]))).toThrow(TypeError);
  });

  it('encodes and decodes base64 like the web', () => {
    const worker = installInto({ getRandomValues: countingRandom() });

    expect(worker.btoa('café')).toBe(btoa('café'));
    expect(worker.atob(' Y2Fm 6Q== ')).toBe(atob(' Y2Fm 6Q== '));
    expect(worker.atob('Y2Fm6Q')).toBe('café');
    expect(errorNameOf(() => worker.btoa('Ž'))).toBe('InvalidCharacterError');
    expect(errorNameOf(() => worker.atob('a'))).toBe('InvalidCharacterError');
  });

  it('installs events, structuredClone, Buffer and process', () => {
    const worker = installInto({ getRandomValues: countingRandom() });
    const target = new worker.EventTarget();
    const received: string[] = [];
    target.addEventListener('ping', (event) => received.push(event.type));
    target.dispatchEvent(new worker.Event('ping'));
    const source = { when: new Date(7), tags: new Map([['a', [1]]]) };
    const copy = worker.structuredClone(source);

    expect(received).toEqual(['ping']);
    expect(copy).toEqual(source);
    expect(copy.tags).not.toBe(source.tags);
    expect(worker.Buffer).toBe(Buffer);
    expect(worker.process).toBe(process);
  });

  it('adds interval and immediate timers on top of setTimeout', () => {
    vi.useFakeTimers();
    const worker = installInto(
      { getRandomValues: countingRandom() },
      { setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout },
    );
    const ticks: string[] = [];
    const id = worker.setInterval(() => ticks.push('tick'), 10);
    worker.setImmediate((value) => ticks.push(value), 'immediate');

    vi.advanceTimersByTime(25);
    worker.clearInterval(id);
    vi.advanceTimersByTime(50);

    expect(ticks).toEqual(['immediate', 'tick', 'tick']);
  });

  it('completes the bare process Metro defines without replacing it', () => {
    const metroProcess = { env: { NODE_ENV: 'production' } };
    const worker = installInto({ getRandomValues: countingRandom() }, { process: metroProcess });

    expect(worker.process).toBe(metroProcess);
    expect(worker.process.env).toEqual({ NODE_ENV: 'production' });
    expect(worker.process.nextTick).toBe(process.nextTick);
    expect(worker.process.platform).toBe('ios');
    expect(worker.process.version).toBe('v22.0.0');
    expect(worker.process.versions).toEqual({ node: '22.0.0' });
    expect(worker.process.cwd()).toBe(process.cwd());
    expect(worker.process.emitWarning).toBe(process.emitWarning);
  });

  it('keeps an existing global', () => {
    const existingUrl = { existing: true };
    const existingRandom = vi.fn((view: Uint8Array) => view.fill(0xab));
    const worker = installInto(
      { getRandomValues: undefined, log: vi.fn() },
      { URL: existingUrl, crypto: { getRandomValues: existingRandom } },
    );

    expect(worker.URL).toBe(existingUrl);
    expect(worker.crypto.getRandomValues).toBe(existingRandom);
    expect(worker.crypto.randomUUID()).toBe('abababab-abab-4bab-abab-abababababab');
  });
});
