import { installWorkerGlobals } from '@relay/react-native-node';
import { scheduleOnRN } from 'react-native-worklets';
import { bootCore } from './boot-core';
import { nativeLogOf, nativeRandomOf } from './native-globals';
import { openWorkerDatabase } from './open-worker-database';
import { createWorkerCoreChannel } from './worklets-channel';

export function installWorkerEnvironment(): void {
  'worklet';
  try {
    installWorkerGlobals({
      getRandomValues: nativeRandomOf(globalThis),
      log: nativeLogOf(globalThis),
    });
  } catch (error) {
    nativeLogOf(globalThis)('error', `Failed to install the worker globals: ${String(error)}`);
  }
}

export function workerMain(toApp: (message: unknown) => void): void {
  'worklet';
  try {
    bootCore(createWorkerCoreChannel(toApp), openWorkerDatabase, 'worker');
  } catch (error) {
    const message = `The worker core failed to start: ${String(error)}`;
    nativeLogOf(globalThis)('error', message);
    try {
      scheduleOnRN(toApp, { type: 'boot.failed', error: { code: 'internal', message } });
    } catch {
      return;
    }
  }
}
