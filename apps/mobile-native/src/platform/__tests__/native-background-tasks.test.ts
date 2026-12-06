import { DeviceEventEmitter, NativeModules } from 'react-native';
import { nativeBackgroundTasks } from '../../../modules/relay-worker-glue/background-tasks';
import type { BackgroundBegin } from '../background-time';

interface TaskModuleStub {
  readonly calls: string[];
  expireDuringBegin: boolean;
  answer: number | null;
  readonly beginBackgroundTask: (name: string) => number;
  readonly endBackgroundTask: (id: number) => void;
  readonly addListener: (event: string) => void;
  readonly removeListeners: (count: number) => void;
}

const expireTask = (id: number): void => {
  DeviceEventEmitter.emit('expired', { id });
};

const endOf = (begun: BackgroundBegin | undefined): void => {
  expect(typeof begun).toBe('object');
  if (typeof begun !== 'object') {
    return;
  }
  begun.end();
};

const taskModule = (): TaskModuleStub => {
  let next = 0;
  const stub: TaskModuleStub = {
    calls: [],
    expireDuringBegin: false,
    answer: null,
    beginBackgroundTask: () => {
      next += 1;
      stub.calls.push(`begin ${String(next)}`);
      if (stub.expireDuringBegin) {
        expireTask(next);
      }
      return stub.answer ?? next;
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

    endOf(time?.begin(() => undefined));

    expect(stub.calls).toEqual(['listen expired', 'begin 1', 'end 1']);
  });

  it('reports an expiry once and not after the token ended', () => {
    const expiries: string[] = [];
    const time = nativeBackgroundTasks();
    const token = time?.begin(() => expiries.push('first'));
    endOf(time?.begin(() => expiries.push('second')));

    expireTask(2);
    expireTask(1);
    expireTask(1);
    endOf(token);

    expect(expiries).toEqual(['first']);
  });

  it('keeps an expiry that arrives while the task is being registered', async () => {
    const expiries: string[] = [];
    const time = nativeBackgroundTasks();
    stub.expireDuringBegin = true;

    const token = time?.begin(() => expiries.push('expired'));
    expect(typeof token).toBe('object');
    await Promise.resolve();

    expect(expiries).toEqual(['expired']);
  });

  it('forgets an expiry for a task nobody registers', async () => {
    const expiries: string[] = [];
    const time = nativeBackgroundTasks();

    expireTask(1);
    const token = time?.begin(() => expiries.push('expired'));
    await Promise.resolve();

    expect(expiries).toEqual([]);
    endOf(token);
  });

  it('tells an expiry during registration apart from a refused task', () => {
    const time = nativeBackgroundTasks();

    stub.answer = -2;
    const expired = time?.begin(() => undefined);
    stub.answer = -1;
    const refused = time?.begin(() => undefined);

    expect([expired, refused]).toEqual(['expired', 'refused']);
  });

  it('stops listening when the session disposes it', () => {
    const expiries: string[] = [];
    const time = nativeBackgroundTasks();
    time?.begin(() => expiries.push('expired'));

    time?.dispose();
    expireTask(1);

    expect(expiries).toEqual([]);
    expect(stub.calls).toEqual(['listen expired', 'begin 1', 'unlisten 1']);
  });
});
