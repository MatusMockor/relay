import { NativeEventEmitter, NativeModules } from 'react-native';
import { z } from 'zod';
import type { BackgroundTime, BackgroundToken } from '../../src/platform/background-time';

const BACKGROUND_TASK_NAME = 'relay-send';

const callable = z.custom<(...args: unknown[]) => unknown>((value) => typeof value === 'function');

const BackgroundTasksModuleSchema = z.object({
  beginBackgroundTask: callable,
  endBackgroundTask: callable,
  addListener: callable,
  removeListeners: callable,
});
const BackgroundTaskIdSchema = z.number().int().nonnegative();
const ExpiredEventSchema = z.object({ id: BackgroundTaskIdSchema });

type BackgroundTasksModule = z.infer<typeof BackgroundTasksModuleSchema>;

class TaskExpiries {
  private readonly waiting = new Map<number, () => void>();
  private readonly expired = new Set<number>();

  constructor(emitter: NativeEventEmitter) {
    emitter.addListener('expired', (event: unknown) => {
      const id = ExpiredEventSchema.safeParse(event).data?.id;
      if (id === undefined) {
        return;
      }
      this.expire(id);
    });
  }

  watch(id: number, onExpired: () => void): void {
    if (!this.expired.delete(id)) {
      this.waiting.set(id, onExpired);
      return;
    }
    queueMicrotask(onExpired);
  }

  forget(id: number): void {
    this.waiting.delete(id);
    this.expired.delete(id);
  }

  private expire(id: number): void {
    const onExpired = this.waiting.get(id);
    if (onExpired === undefined) {
      this.expired.add(id);
      return;
    }
    this.waiting.delete(id);
    onExpired();
  }
}

const beginTask = (
  tasks: BackgroundTasksModule,
  expiries: TaskExpiries,
  onExpired: () => void,
): BackgroundToken | null => {
  const begun = BackgroundTaskIdSchema.safeParse(
    Reflect.apply(tasks.beginBackgroundTask, tasks, [BACKGROUND_TASK_NAME]),
  );
  if (!begun.success) {
    return null;
  }
  const id = begun.data;
  let ended = false;
  expiries.watch(id, () => {
    if (ended) {
      return;
    }
    onExpired();
  });
  return {
    end: () => {
      if (ended) {
        return;
      }
      ended = true;
      expiries.forget(id);
      Reflect.apply(tasks.endBackgroundTask, tasks, [id]);
    },
  };
};

export const nativeBackgroundTasks = (): BackgroundTime | null => {
  const module: unknown = Reflect.get(NativeModules, 'RelayBackgroundTasks');
  const tasks = BackgroundTasksModuleSchema.safeParse(module);
  if (!tasks.success) {
    return null;
  }
  const expiries = new TaskExpiries(new NativeEventEmitter(tasks.data));
  return { begin: (onExpired) => beginTask(tasks.data, expiries, onExpired) };
};
