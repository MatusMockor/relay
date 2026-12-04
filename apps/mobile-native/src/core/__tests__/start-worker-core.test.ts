import { NativeModules } from 'react-native';
import { createWorkletRuntime } from 'react-native-worklets';
import { NO_DEV_TRUST } from '@relay/react-native-node/sockets';
import { memoryPlatform } from '../../../test/support/memory-platform';
import { startWorkerCore } from '../start-worker-core';

jest.mock('react-native-worklets', () => ({
  __esModule: true,
  createWorkletRuntime: jest.fn(() => ({ name: 'relay-core' })),
  scheduleOnRuntime: jest.fn(),
  scheduleOnRN: jest.fn(),
}));

describe('startWorkerCore', () => {
  const installOnWorker = jest.fn();

  beforeEach(() => {
    Reflect.set(NativeModules, 'RelayWorkerGlue', { install: () => true });
    Reflect.set(globalThis, '__relayInstallOnWorker', installOnWorker);
  });

  afterEach(() => {
    Reflect.deleteProperty(NativeModules, 'RelayWorkerGlue');
    Reflect.deleteProperty(globalThis, '__relayInstallOnWorker');
  });

  it('reuses one worker runtime across boot retries', () => {
    startWorkerCore(memoryPlatform(NO_DEV_TRUST));
    startWorkerCore(memoryPlatform(NO_DEV_TRUST));

    expect(jest.mocked(createWorkletRuntime)).toHaveBeenCalledTimes(1);
    expect(installOnWorker).toHaveBeenCalledTimes(1);
  });
});
