import { NativeEventEmitter, NativeModules } from 'react-native';
import { z } from 'zod';
import type { RefreshListener, RefreshTaskApi } from '../../src/background/refresh-task-api';
import { inertRefreshTasks } from './inert-refresh-tasks';

const callable = z.custom<(...args: unknown[]) => unknown>((value) => typeof value === 'function');

const RefreshTasksModuleSchema = z.object({
  takePendingRefresh: callable,
  finishRefresh: callable,
  scheduleRefresh: callable,
  addListener: callable,
  removeListeners: callable,
  simulateRefreshForTesting: callable.optional(),
});
const RefreshIdSchema = z.string().min(1).max(128);
const RefreshEventSchema = z.object({ id: RefreshIdSchema });
const PendingSchema = RefreshIdSchema.nullable().catch(null);
const FinishedSchema = z.boolean().catch(false);
const ScheduleResultSchema = z
  .enum(['scheduled', 'unavailable', 'too_many', 'not_permitted', 'failed'])
  .catch('failed');

type RefreshTasksModule = z.infer<typeof RefreshTasksModuleSchema>;
type NativeMethod = (...args: unknown[]) => unknown;

const callQuietly = async (
  module: RefreshTasksModule,
  method: NativeMethod,
  args: readonly unknown[],
): Promise<unknown> => {
  try {
    return await Reflect.apply(method, module, args);
  } catch {
    return undefined;
  }
};

const listenTo = (
  emitter: NativeEventEmitter,
  event: 'refreshStarted' | 'refreshExpired',
  listener: RefreshListener,
): (() => void) => {
  const subscription = emitter.addListener(event, (body: unknown) => {
    const parsed = RefreshEventSchema.safeParse(body);
    if (!parsed.success) {
      return;
    }
    listener(parsed.data.id);
  });
  return () => {
    subscription.remove();
  };
};

const linkedApi = (module: RefreshTasksModule): RefreshTaskApi => {
  const emitter = new NativeEventEmitter(module);
  const api: RefreshTaskApi = {
    onStarted: (listener) => listenTo(emitter, 'refreshStarted', listener),
    onExpired: (listener) => listenTo(emitter, 'refreshExpired', listener),
    takePending: () => {
      try {
        return PendingSchema.parse(Reflect.apply(module.takePendingRefresh, module, []));
      } catch {
        return null;
      }
    },
    finish: async (id, success) =>
      FinishedSchema.parse(await callQuietly(module, module.finishRefresh, [id, success])),
    schedule: async (minutes) =>
      ScheduleResultSchema.parse(await callQuietly(module, module.scheduleRefresh, [minutes])),
  };
  const simulate = module.simulateRefreshForTesting;
  if (simulate === undefined) {
    return api;
  }
  return {
    ...api,
    simulateForTesting: async (delayMs) => {
      await callQuietly(module, simulate, [delayMs]);
    },
  };
};

const warnToConsole = (message: string): void => {
  console.warn(message);
};

export const refreshTasksOf = (
  module: unknown,
  warn: (message: string) => void = warnToConsole,
): RefreshTaskApi => {
  const parsed = RefreshTasksModuleSchema.safeParse(module);
  if (!parsed.success) {
    return inertRefreshTasks(warn);
  }
  return linkedApi(parsed.data);
};

const resolvedOnFirstUse = (resolve: () => RefreshTaskApi): RefreshTaskApi => {
  const state: { api: RefreshTaskApi | null } = { api: null };
  const api = (): RefreshTaskApi => {
    state.api ??= resolve();
    return state.api;
  };
  return {
    onStarted: (listener) => api().onStarted(listener),
    onExpired: (listener) => api().onExpired(listener),
    takePending: () => api().takePending(),
    finish: (id, success) => api().finish(id, success),
    schedule: (minutes) => api().schedule(minutes),
    get simulateForTesting() {
      return api().simulateForTesting;
    },
  };
};

export const nativeRefreshTasks: RefreshTaskApi = resolvedOnFirstUse(() =>
  refreshTasksOf(Reflect.get(NativeModules, 'RelayRefreshTasks')),
);
