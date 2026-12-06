import { DeviceEventEmitter, NativeModules } from 'react-native';
import { nativeBackgroundTasks } from '../../../modules/relay-worker-glue/background-tasks';

interface TaskModuleStub {
  readonly calls: string[];
  expireDuringBegin: boolean;
  readonly beginBackgroundTask: (name: string) => number;
  readonly endBackgroundTask: (id: number) => void;
  readonly addListener: (event: string) => void;
  readonly removeListeners: (count: number) => void;
}

const expireTask = (id: number): void => {
  DeviceEventEmitter.emit('expired', { id });
};

const taskModule = (): TaskModuleStub => {
  let next = 0;
  const stub: TaskModuleStub = {
    calls: [],
    expireDuringBegin: false,
    beginBackgroundTask: () => {
      next += 1;
      stub.calls.push(`begin ${String(next)}`);
      if (stub.expireDuringBegin) {
        expireTask(next);
      }
      return next;
    },
    endBackgroundTask: (id) => {
      stub.calls.push(`end ${String(id)}`);
    },
    addListener: (event) => {
      stub.calls.push(`listen ${event}`);
    },
    removeListeners: (count) => {
      stub.calls.push(`unlisten ${String(count)}`);
    },
  };
  return stub;
};

describe('nativeBackgroundTasks', () => {
  let stub: TaskModuleStub;

  beforeEach(() => {
    stub = taskModule();
    Reflect.set(NativeModules, 'RelayBackgroundTasks', stub);
  });

  afterEach(() => {
    Reflect.deleteProperty(NativeModules, 'RelayBackgroundTasks');
    DeviceEventEmitter.removeAllListeners('expired');
  });

  it('listens for expiries before any task begins and keeps listening', () => {
    const time = nativeBackgroundTasks();

    time?.begin(() => undefined)?.end();

    expect(stub.calls).toEqual(['listen expired', 'begin 1', 'end 1']);
  });

  it('reports an expiry once and not after the token ended', () => {
    const expiries: string[] = [];
    const time = nativeBackgroundTasks();
    const token = time?.begin(() => expiries.push('first'));
    time?.begin(() => expiries.push('second'))?.end();

    expireTask(2);
    expireTask(1);
    expireTask(1);
    token?.end();

    expect(expiries).toEqual(['first']);
  });

  it('keeps an expiry that arrives before the token is watched', async () => {
    const expiries: string[] = [];
    const time = nativeBackgroundTasks();
    stub.expireDuringBegin = true;

    const token = time?.begin(() => expiries.push('expired'));
    expect(token).not.toBeNull();
    await Promise.resolve();

    expect(expiries).toEqual(['expired']);
  });
});
