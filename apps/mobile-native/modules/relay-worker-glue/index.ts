import { NativeModules } from 'react-native';
import type { WorkletRuntime } from 'react-native-worklets';
import { z } from 'zod';

const callable = z.custom<(...args: unknown[]) => unknown>((value) => typeof value === 'function');

const GlueModuleSchema = z.object({ install: callable });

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
