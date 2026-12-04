import type { FromCore } from '@relay/mobile-core';
import { installWorkerGlobals } from '@relay/react-native-node';
import { nativeLogOf, nativeRandomOf } from './native-globals';

const SETUP_FAILURE = '__relayWorkerSetupFailure';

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

export const prepareWorkerGlobals = (target: object = globalThis): void => {
  Reflect.deleteProperty(globalThis, SETUP_FAILURE);
  try {
    installWorkerGlobals(
      { getRandomValues: nativeRandomOf(target), log: nativeLogOf(target) },
      target,
    );
  } catch (error) {
    const message = `The worker globals failed to install: ${String(error)}`;
    logError(message);
    Reflect.set(globalThis, SETUP_FAILURE, message);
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
