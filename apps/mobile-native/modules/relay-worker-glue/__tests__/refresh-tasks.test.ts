import { DeviceEventEmitter } from 'react-native';
import { refreshTasksNative } from '../../../test/support/refresh-tasks-native';
import { refreshTasksOf } from '../refresh-tasks';

const NOT_LINKED = 'The RelayRefreshTasks native module is not linked, background refresh is off';

describe('refresh task binding', () => {
  afterEach(() => {
    DeviceEventEmitter.removeAllListeners('refreshStarted');
    DeviceEventEmitter.removeAllListeners('refreshExpired');
  });

  it('validates the native module and its events', async () => {
    const native = refreshTasksNative();
    const api = refreshTasksOf(native);
    const started: unknown[] = [];
    const expired: string[] = [];

    const stopStarted = api.onStarted((refresh) => started.push(refresh));
    const stopExpired = api.onExpired((id) => expired.push(id));
    DeviceEventEmitter.emit('refreshStarted', { id: 'refresh-1', elapsedMs: 120 });
    DeviceEventEmitter.emit('refreshStarted', { id: 'refresh-1' });
    DeviceEventEmitter.emit('refreshStarted', { id: 'refresh-1', elapsedMs: -1 });
    DeviceEventEmitter.emit('refreshStarted', { id: 7, elapsedMs: 0 });
    DeviceEventEmitter.emit('refreshStarted', {});
    DeviceEventEmitter.emit('refreshExpired', { id: 'refresh-1' });
    DeviceEventEmitter.emit('refreshExpired', 'refresh-1');
    stopStarted();
    stopExpired();
    DeviceEventEmitter.emit('refreshStarted', { id: 'refresh-2', elapsedMs: 0 });

    expect(started).toEqual([{ id: 'refresh-1', elapsedMs: 120 }]);
    expect(expired).toEqual(['refresh-1']);

    native.pending = { id: 'refresh-3', elapsedMs: 20_000 };
    expect(api.takePending()).toEqual({ id: 'refresh-3', elapsedMs: 20_000 });
    native.pending = 'refresh-3';
    expect(api.takePending()).toBeNull();

    expect(await api.finish('refresh-3', true)).toBe(true);
    native.finishAnswer = 'yes';
    expect(await api.finish('refresh-3', false)).toBe(false);

    native.scheduleAnswer = 'too_many';
    expect(await api.schedule(30)).toBe('too_many');
    native.scheduleAnswer = 'later';
    expect(await api.schedule(30)).toBe('failed');
    native.scheduleAnswer = Promise.reject(new Error('native failure'));
    expect(await api.schedule(30)).toBe('failed');

    expect(api.simulateForTesting).toBeUndefined();
    expect(native.calls).toEqual([
      'listen refreshStarted',
      'listen refreshExpired',
      'unlisten 1',
      'unlisten 1',
      'takePendingRefresh',
      'takePendingRefresh',
      'finish refresh-3 true',
      'finish refresh-3 false',
      'schedule 30',
      'schedule 30',
      'schedule 30',
    ]);
  });

  it('offers the debug launch only when the native module has it', async () => {
    const delays: unknown[] = [];
    const api = refreshTasksOf({
      ...refreshTasksNative(),
      simulateRefreshForTesting: (delayMs: unknown) => {
        delays.push(delayMs);
        return Promise.resolve(null);
      },
    });

    await api.simulateForTesting?.(10_000);

    expect(delays).toEqual([10_000]);
  });

  it('answers an inert API without the native module', async () => {
    const warnings: string[] = [];
    const warn = (message: string) => warnings.push(message);

    const missing = refreshTasksOf(undefined, warn);
    const incomplete = refreshTasksOf(
      { takePendingRefresh: () => ({ id: 'refresh-1', elapsedMs: 0 }) },
      warn,
    );

    for (const api of [missing, incomplete]) {
      const stop = api.onStarted(() => undefined);
      stop();
      api.onExpired(() => undefined)();
      expect(api.takePending()).toBeNull();
      expect(await api.finish('refresh-1', true)).toBe(false);
      expect(await api.schedule(30)).toBe('unavailable');
      expect(api.simulateForTesting).toBeUndefined();
    }
    expect(warnings).toEqual([NOT_LINKED, NOT_LINKED]);
  });
});
