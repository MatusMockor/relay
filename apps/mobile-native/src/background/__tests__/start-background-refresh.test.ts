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
      acquire: () => world.owner.acquire('background'),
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
    const register = jest.spyOn(AppRegistry, 'registerComponent');
    cleanups.push(() => {
      register.mockRestore();
    });
    register.mockImplementation((name) => {
      native.calls.push('register');
      return name;
    });

    jest.requireActual<object>('../../../index');

    expect(native.calls).toEqual([
      'listen refreshStarted',
      'listen refreshExpired',
      'takePendingRefresh',
      'register',
    ]);
  });
});
