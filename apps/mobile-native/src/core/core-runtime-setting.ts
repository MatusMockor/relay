import Constants from 'expo-constants';
import { z } from 'zod';

export type CoreRuntime = 'worker' | 'in-process';

const DEFAULT_CORE_RUNTIME: CoreRuntime = 'worker';

const CoreRuntimeSchema = z.enum(['worker', 'in-process']);
const ExtraSchema = z.object({ coreRuntime: z.unknown().optional() });

const warnOnConsole = (line: string): void => {
  console.warn(line);
};

export const coreRuntimeOf = (
  extra: unknown,
  warn: (line: string) => void = warnOnConsole,
): CoreRuntime => {
  const configured = ExtraSchema.safeParse(extra);
  if (!configured.success || configured.data.coreRuntime === undefined) {
    return DEFAULT_CORE_RUNTIME;
  }
  const runtime = CoreRuntimeSchema.safeParse(configured.data.coreRuntime);
  if (runtime.success) {
    return runtime.data;
  }
  warn(
    `Unknown core runtime ${JSON.stringify(configured.data.coreRuntime)}, using ${DEFAULT_CORE_RUNTIME}`,
  );
  return DEFAULT_CORE_RUNTIME;
};

export const CORE_RUNTIME: CoreRuntime = coreRuntimeOf(Constants.expoConfig?.extra);
