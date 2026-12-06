import { type EventSubscription, NativeEventEmitter, NativeModules } from 'react-native';
import { z } from 'zod';
import type { BackgroundBegin, BackgroundTime } from '../../src/platform/background-time';

const BACKGROUND_TASK_NAME = 'relay-send';
const EXPIRED_WHILE_REGISTERING = -2;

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

interface Registration {
  readonly begun: unknown;
  readonly early: ReadonlySet<number>;
}

class TaskExpiries {
  private readonly waiting = new Map<number, () => void>();
  private readonly subscription: EventSubscription;
  private early: Set<number> | null = null;

  constructor(emitter: NativeEventEmitter) {
    this.subscription = emitter.addListener('expired', (event: unknown) => {
      const id = ExpiredEventSchema.safeParse(event).data?.id;
      if (id === undefined) {
        return;
      }
      this.expire(id);
    });
  }

  register(begin: () => unknown): Registration {
    const early = new Set<number>();
    this.early = early;
    try {
      return { begun: begin(), early };
    } finally {
      this.early = null;
    }
  }

  watch(id: number, early: ReadonlySet<number>, onExpired: () => void): void {
    if (early.has(id)) {
      queueMicrotask(onExpired);
      return;
    }
    this.waiting.set(id, onExpired);
  }

  forget(id: number): void {
    this.waiting.delete(id);
  }

  dispose(): void {
    this.subscription.remove();
    this.waiting.clear();
  }

  private expire(id: number): void {
    const onExpired = this.waiting.get(id);
    if (onExpired === undefined) {
      this.early?.add(id);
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
): BackgroundBegin => {
  const { begun, early } = expiries.register(() =>
    Reflect.apply(tasks.beginBackgroundTask, tasks, [BACKGROUND_TASK_NAME]),
  );
  const id = BackgroundTaskIdSchema.safeParse(begun);
  if (!id.success) {
    return begun === EXPIRED_WHILE_REGISTERING ? 'expired' : 'refused';
  }
  let ended = false;
  expiries.watch(id.data, early, () => {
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
      expiries.forget(id.data);
      Reflect.apply(tasks.endBackgroundTask, tasks, [id.data]);
    },
  };
};

export interface NativeBackgroundTasks extends BackgroundTime {
  dispose(): void;
}

export const nativeBackgroundTasks = (): NativeBackgroundTasks | null => {
  const module: unknown = Reflect.get(NativeModules, 'RelayBackgroundTasks');
  const tasks = BackgroundTasksModuleSchema.safeParse(module);
  if (!tasks.success) {
    return null;
  }
  const expiries = new TaskExpiries(new NativeEventEmitter(tasks.data));
  return {
    begin: (onExpired) => beginTask(tasks.data, expiries, onExpired),
    dispose: () => {
      expiries.dispose();
    },
  };
};
