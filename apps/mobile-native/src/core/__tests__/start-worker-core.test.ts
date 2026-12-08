import { NativeModules } from 'react-native';
import * as worklets from 'react-native-worklets';
import { NO_DEV_TRUST } from '@relay/react-native-node/sockets';
import { memoryPlatform } from '../../../test/support/memory-platform';
import { startWorkerCore } from '../start-worker-core';
import { workerMain } from '../worker-entry';

describe('startWorkerCore', () => {
  const installOnWorker = jest.fn();
  const createWorkletRuntime = jest.spyOn(worklets, 'createWorkletRuntime');
  const scheduleOnRuntime = jest.spyOn(worklets, 'scheduleOnRuntime');

  beforeEach(() => {
    scheduleOnRuntime.mockImplementation(() => undefined);
    Reflect.set(NativeModules, 'RelayWorkerGlue', { install: () => true });
    Reflect.set(globalThis, '__relayInstallOnWorker', installOnWorker);
  });

  afterEach(() => {
    Reflect.deleteProperty(NativeModules, 'RelayWorkerGlue');
    Reflect.deleteProperty(globalThis, '__relayInstallOnWorker');
  });

  it('reuses one worker runtime across boot retries', () => {
    startWorkerCore(memoryPlatform(NO_DEV_TRUST), {});
    startWorkerCore(memoryPlatform(NO_DEV_TRUST), {});

    expect(createWorkletRuntime).toHaveBeenCalledTimes(1);
    expect(installOnWorker).toHaveBeenCalledTimes(1);
  });

  it('hands the core options to the worker boot', () => {
    const options = { historyCadence: { startDelayMs: 1 } };

    startWorkerCore(memoryPlatform(NO_DEV_TRUST), options);

    const boot = scheduleOnRuntime.mock.calls.findLast((call) => call[1] === workerMain);
    expect(boot?.slice(3)).toEqual([options]);
  });
});
