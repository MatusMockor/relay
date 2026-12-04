import type { FromCore } from '@relay/mobile-core';
import { installWorkerGlobals } from '@relay/react-native-node';
import { nativeLogOf, nativeRandomOf } from './native-globals';

const SETUP_FAILURE = '__relayWorkerSetupFailure';
const NO_NATIVE_RANDOM = 'The native random source is not installed on the worker';

const failureMessageOf = (value: unknown): string | undefined =>
  typeof value === 'string' ? value : undefined;

const logError = (line: string): void => {
  nativeLogOf(globalThis)('error', line);
};

const reportBootFailure = (post: (message: FromCore) => void, message: string): void => {
  logError(message);
  try {
    post({ type: 'boot.failed', error: { code: 'internal', message } });
  } catch {
    return;
  }
};

const recordSetupFailure = (message: string): void => {
  logError(message);
  Reflect.set(globalThis, SETUP_FAILURE, message);
};

export const prepareWorkerGlobals = (target: object = globalThis): void => {
  Reflect.deleteProperty(globalThis, SETUP_FAILURE);
  try {
    const getRandomValues = nativeRandomOf(target);
    installWorkerGlobals({ getRandomValues, log: nativeLogOf(target) }, target);
    if (getRandomValues === undefined) {
      recordSetupFailure(NO_NATIVE_RANDOM);
    }
  } catch (error) {
    recordSetupFailure(`The worker globals failed to install: ${String(error)}`);
  }
};

export const bootWorkerCore = (post: (message: FromCore) => void, boot: () => void): void => {
  const setupFailure = failureMessageOf(Reflect.get(globalThis, SETUP_FAILURE));
  if (setupFailure !== undefined) {
    reportBootFailure(post, setupFailure);
    return;
  }
  try {
    boot();
  } catch (error) {
    reportBootFailure(post, `The worker core failed to start: ${String(error)}`);
  }
};
