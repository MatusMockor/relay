import { NativeEventEmitter, NativeModules } from 'react-native';
import type { WorkletRuntime } from 'react-native-worklets';
import { z } from 'zod';
import type { BackgroundTime, BackgroundToken } from '../../src/platform/background-time';

const callable = z.custom<(...args: unknown[]) => unknown>((value) => typeof value === 'function');

const GlueModuleSchema = z.object({ install: callable });
const BundleIdentifierModuleSchema = z.object({ bundleIdentifier: callable });
const BundleIdentifierSchema = z.string().min(1);

export const nativeBundleIdentifier = (): string | undefined => {
  const glue = BundleIdentifierModuleSchema.safeParse(
    Reflect.get(NativeModules, 'RelayWorkerGlue'),
  );
  if (!glue.success) {
    return undefined;
  }
  const identifier = BundleIdentifierSchema.safeParse(
    Reflect.apply(glue.data.bundleIdentifier, glue.data, []),
  );
  return identifier.success ? identifier.data : undefined;
};

export const installMainRuntimeGlue = (): void => {
  const glue = GlueModuleSchema.safeParse(Reflect.get(NativeModules, 'RelayWorkerGlue'));
  if (!glue.success) {
    throw new Error('The RelayWorkerGlue native module is not linked');
  }
  if (Reflect.apply(glue.data.install, glue.data, []) !== true) {
    throw new Error('RelayWorkerGlue could not reach the React Native runtime');
  }
};

export const installWorkerGlue = (runtime: WorkletRuntime): void => {
  installMainRuntimeGlue();
  const installOnWorker = callable.safeParse(Reflect.get(globalThis, '__relayInstallOnWorker'));
  if (!installOnWorker.success) {
    throw new Error('RelayWorkerGlue did not define __relayInstallOnWorker');
  }
  installOnWorker.data(runtime);
};

const BACKGROUND_TASK_NAME = 'relay-send';

const BackgroundTasksModuleSchema = z.object({
  beginBackgroundTask: callable,
  endBackgroundTask: callable,
  addListener: callable,
  removeListeners: callable,
});
const BackgroundTaskIdSchema = z.number().int().nonnegative();
const ExpiredEventSchema = z.object({ id: BackgroundTaskIdSchema });

type BackgroundTasksModule = z.infer<typeof BackgroundTasksModuleSchema>;

const beginTask = (
  tasks: BackgroundTasksModule,
  emitter: NativeEventEmitter,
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
  const subscription = emitter.addListener('expired', (event: unknown) => {
    if (ended || ExpiredEventSchema.safeParse(event).data?.id !== id) {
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
      subscription.remove();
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
  const emitter = new NativeEventEmitter(tasks.data);
  return { begin: (onExpired) => beginTask(tasks.data, emitter, onExpired) };
};
