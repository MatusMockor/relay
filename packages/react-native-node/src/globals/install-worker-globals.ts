import structuredClone from '@ungap/structured-clone';
import { Event, EventTarget } from 'event-target-shim';
import { URL, URLSearchParams } from 'whatwg-url-without-unicode';
import { Buffer } from '../shims/buffer';
import process from '../shims/process';
import { atob, btoa } from './base64-globals';
import {
  createRandomUUID,
  type NativeRandom,
  type RandomValues,
  secureRandomValues,
  type WorkerLog,
} from './secure-random';
import { RelayTextDecoder, RelayTextEncoder } from './text-codec';
import { createTimerGlobals } from './timer-globals';

export type { NativeRandom, WorkerLog } from './secure-random';

export interface WorkerGlobalsNative {
  getRandomValues: NativeRandom | undefined;
  log?: WorkerLog;
}

const defineMissing = (target: object, name: string, create: () => unknown): void => {
  if (Reflect.get(target, name) !== undefined) {
    return;
  }
  Reflect.defineProperty(target, name, { value: create(), writable: true, configurable: true });
};

const installTimers = (target: object): void => {
  const scheduleTimeout: unknown = Reflect.get(target, 'setTimeout');
  const cancelTimeout: unknown = Reflect.get(target, 'clearTimeout');
  if (typeof scheduleTimeout !== 'function' || typeof cancelTimeout !== 'function') {
    return;
  }
  const timers = createTimerGlobals(
    (callback, delay): unknown => Reflect.apply(scheduleTimeout, target, [callback, delay]),
    (handle) => {
      Reflect.apply(cancelTimeout, target, [handle]);
    },
  );
  defineMissing(target, 'setInterval', () => timers.setInterval);
  defineMissing(target, 'clearInterval', () => timers.clearInterval);
  defineMissing(target, 'setImmediate', () => timers.setImmediate);
  defineMissing(target, 'clearImmediate', () => timers.clearImmediate);
};

const installCrypto = (target: object, native: WorkerGlobalsNative): void => {
  defineMissing(target, 'crypto', () => ({}));
  const crypto: unknown = Reflect.get(target, 'crypto');
  if (typeof crypto !== 'object' || crypto === null) {
    return;
  }
  defineMissing(crypto, 'getRandomValues', () =>
    secureRandomValues(native.getRandomValues, native.log),
  );
  const randomValues: RandomValues = (view) =>
    Reflect.apply(Reflect.get(crypto, 'getRandomValues') as RandomValues, crypto, [view]);
  defineMissing(crypto, 'randomUUID', () => createRandomUUID(randomValues));
};

export const installWorkerGlobals = (
  native: WorkerGlobalsNative,
  target: object = globalThis,
): void => {
  defineMissing(target, 'Buffer', () => Buffer);
  defineMissing(target, 'process', () => process);
  installTimers(target);
  defineMissing(target, 'URL', () => URL);
  defineMissing(target, 'URLSearchParams', () => URLSearchParams);
  defineMissing(target, 'EventTarget', () => EventTarget);
  defineMissing(target, 'Event', () => Event);
  defineMissing(target, 'structuredClone', () => structuredClone);
  defineMissing(target, 'atob', () => atob);
  defineMissing(target, 'btoa', () => btoa);
  defineMissing(target, 'TextEncoder', () => RelayTextEncoder);
  defineMissing(target, 'TextDecoder', () => RelayTextDecoder);
  installCrypto(target, native);
};
