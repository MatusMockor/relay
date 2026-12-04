import type { NativeRandom, WorkerLog } from '@relay/react-native-node';
import { z } from 'zod';

const NativeFunctionSchema = z.custom<(...args: unknown[]) => unknown>(
  (value) => typeof value === 'function',
);

const nativeFunction = (target: object, name: string): ((...args: unknown[]) => unknown) | null => {
  const parsed = NativeFunctionSchema.safeParse(Reflect.get(target, name));
  return parsed.success ? parsed.data : null;
};

export const nativeRandomOf = (target: object): NativeRandom | undefined => {
  const random = nativeFunction(target, '__relayGetRandomValues');
  if (random === null) {
    return undefined;
  }
  return (buffer, byteOffset, byteLength) => {
    random(buffer, byteOffset, byteLength);
  };
};

export const nativeLogOf = (target: object): WorkerLog => {
  const log = nativeFunction(target, '__relayNativeLog');
  return (level, line) => {
    try {
      log?.(level, line);
    } catch {
      return;
    }
  };
};
