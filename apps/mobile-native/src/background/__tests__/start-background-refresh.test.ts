import { render, screen, waitFor } from '@testing-library/react-native';
import { createElement } from 'react';
import { AppRegistry, AppState, DeviceEventEmitter, NativeModules, Text } from 'react-native';
import { MemoryRefreshTaskApi } from '../../../test/support/memory-refresh-task-api';
import { expectNeverHappens } from '../../../test/support/never-happens';
import { refreshTasksNative } from '../../../test/support/refresh-tasks-native';
import type { Cleanups } from '../../../test/support/send-world';
import { type SessionWorld, startSessionWorld } from '../../../test/support/session-world';
import { BootGate } from '../../session/BootGate';
import { BACKGROUND_REFRESH_BUDGET_MS } from '../refresh-timing';
import { startBackgroundRefresh } from '../start-background-refresh';

jest.setTimeout(60_000);

describe('startBackgroundRefresh', () => {
  const original: unknown = Reflect.get(AppState, 'currentState');
  const cleanups: Cleanups = [];

  beforeEach(() => {
    Reflect.set(AppState, 'currentState', 'background');
  });

  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
    Reflect.set(AppState, 'currentState', original);
  });

  const started = (api: MemoryRefreshTaskApi, budgetMs = BACKGROUND_REFRESH_BUDGET_MS) => {
    const world = startSessionWorld(cleanups);
    const logs: string[] = [];
    const stop = startBackgroundRefresh({
      api,
      hold: () => world.owner.hold('background'),
      budgetMs,
      log: (line) => logs.push(line),
    });
    cleanups.push(stop);
    return { world, logs };
  };

  const gateWith = (world: SessionWorld, api: MemoryRefreshTaskApi, logs: string[]) =>
    createElement(BootGate, {
      owner: world.owner,
      refresh: { tasks: api, log: (line: string) => logs.push(line) },
      children: () => createElement(Text, null, 'Pripravené'),
    });

  it('runs a refresh that started before JavaScript subscribed', async () => {
    const api = new MemoryRefreshTaskApi();
    api.launchBeforeSubscribe('cold-start');

    const { world, logs } = started(api);

    await waitFor(() => {
      expect(api.finishes).toEqual([{ id: 'cold-start', success: true, accepted: true }]);
    });
    expect(world.boots()).toBe(1);
    expect(logs).toEqual(['relay-background-refresh finished: success']);
  });

  it('counts the budget from the native start of a refresh', async () => {
    const api = new MemoryRefreshTaskApi();
    api.launchBeforeSubscribe('twenty-seconds-old', 20_000);
    const world = startSessionWorld(cleanups);
    await (
      await world.owner.acquire('background')
    ).connection.ready;
    const held = world.tap.holdRequest('local.accounts.list');
    const logs: string[] = [];
    const startedAt = Date.now();

    cleanups.push(
      startBackgroundRefresh({
        api,
        hold: () => world.owner.hold('background'),
        budgetMs: BACKGROUND_REFRESH_BUDGET_MS,
        log: (line) => logs.push(line),
      }),
    );
    await held.reached;
    await waitFor(
      () => {
        expect(api.finishes).toHaveLength(1);
      },
      { timeout: 8_000, interval: 50 },
    );
    const elapsed = Date.now() - startedAt;
    held.release();

    expect(elapsed).toBeGreaterThanOrEqual(4_900);
    expect(elapsed).toBeLessThan(6_500);
    expect(api.finishes).toEqual([{ id: 'twenty-seconds-old', success: false, accepted: true }]);
    expect(logs).toEqual(['relay-background-refresh finished: failed (timeout)']);
  });

  it('does not boot for a refresh whose budget is already spent', async () => {
    const api = new MemoryRefreshTaskApi();
    api.launchBeforeSubscribe('too-old', BACKGROUND_REFRESH_BUDGET_MS);

    const { world, logs } = started(api);

    await waitFor(() => {
      expect(api.finishes).toEqual([{ id: 'too-old', success: false, accepted: true }]);
    });
    expect(world.boots()).toBe(0);
    expect(logs).toEqual(['relay-background-refresh finished: failed (timeout)']);
  });

  it('finishes each refresh exactly once', async () => {
    const api = new MemoryRefreshTaskApi();
    const { world } = started(api);

    api.launch('first');
    api.launch('first');
    await waitFor(() => {
      expect(api.finishes).toHaveLength(1);
    });
    world.tap.refuse('local.accounts.list', 1);
    api.launch('second');
    await waitFor(() => {
      expect(api.finishes).toHaveLength(2);
    });
    const held = world.tap.holdRequest('local.accounts.list');
    api.launch('third');
    await held.reached;
    api.expire('third');
    await waitFor(() => {
      expect(api.finishes).toHaveLength(3);
    });
    held.release();

    await expectNeverHappens(() => api.finishes.length > 3);
    expect(api.finishes).toEqual([
      { id: 'first', success: true, accepted: true },
      { id: 'second', success: false, accepted: true },
      { id: 'third', success: false, accepted: false },
    ]);
  });

  it('never runs a refresh that expired before it reached JavaScript', async () => {
    const api = new MemoryRefreshTaskApi();
    const { world, logs } = started(api);

    api.expire('expired-first');
    api.launch('expired-first');

    await expectNeverHappens(() => api.finishes.length > 0 || world.boots() > 0);
    expect(logs).toEqual([]);
  });

  it('schedules the next refresh after the core is ready', async () => {
    const api = new MemoryRefreshTaskApi();
    const world = startSessionWorld(cleanups);
    const logs: string[] = [];

    await render(gateWith(world, api, logs));

    expect(await screen.findByText('Pripravené')).toBeOnTheScreen();
    await waitFor(() => {
      expect(api.schedules).toEqual([30]);
    });
    expect(logs).toEqual([]);
  });

  it('keeps the boot when the refresh object changes identity', async () => {
    const api = new MemoryRefreshTaskApi();
    const world = startSessionWorld(cleanups);
    const logs: string[] = [];
    const view = await render(gateWith(world, api, logs));
    await waitFor(() => {
      expect(api.schedules).toEqual([30]);
    });

    await view.rerender(gateWith(world, api, logs));

    await expectNeverHappens(() => api.schedules.length > 1);
    expect(world.boots()).toBe(1);
    expect(screen.getByText('Pripravené')).toBeOnTheScreen();
  });

  it('keeps working when scheduling is unavailable', async () => {
    const api = new MemoryRefreshTaskApi();
    api.scheduleAnswer = 'unavailable';
    const world = startSessionWorld(cleanups);
    const logs: string[] = [];

    await render(gateWith(world, api, logs));

    expect(await screen.findByText('Pripravené')).toBeOnTheScreen();
    await waitFor(() => {
      expect(logs).toEqual(['relay-background-refresh not scheduled: unavailable']);
    });
    expect(api.schedules).toEqual([30]);
  });

  it('starts at import without rendering', () => {
    const native = refreshTasksNative();
    Reflect.set(NativeModules, 'RelayRefreshTasks', native);
    Reflect.set(NativeModules, 'TcpSockets', {
      addListener: () => undefined,
      removeListeners: () => undefined,
    });
    cleanups.push(() => {
      Reflect.deleteProperty(NativeModules, 'RelayRefreshTasks');
      Reflect.deleteProperty(NativeModules, 'TcpSockets');
      DeviceEventEmitter.removeAllListeners('refreshStarted');
      DeviceEventEmitter.removeAllListeners('refreshExpired');
    });
    const registerComponent = AppRegistry.registerComponent.bind(AppRegistry);
    const register = jest.spyOn(AppRegistry, 'registerComponent');
    cleanups.push(() => {
      register.mockRestore();
    });
    register.mockImplementation((...args) => {
      native.calls.push('register');
      return registerComponent(...args);
    });

    jest.requireActual<object>('../../../index');

    expect(AppRegistry.getAppKeys()).toContain('main');
    expect(native.calls).toEqual([
      'listen refreshStarted',
      'listen refreshExpired',
      'takePendingRefresh',
      'register',
    ]);
  });
});
