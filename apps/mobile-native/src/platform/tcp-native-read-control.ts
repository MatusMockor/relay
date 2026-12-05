import { NativeModules } from 'react-native';
import { z } from 'zod';
import type { IosExactLeafPin } from './ios-tls-peer-name';

export interface TcpNativeReadControl {
  pause(id: number): void;
  resume(id: number): void;
  readOnce(id: number): Promise<void>;
  startTLS(id: number, options: IosExactLeafPin): Promise<void>;
}

const nativeFunction = z.custom<(...args: never[]) => unknown>(
  (value) => typeof value === 'function',
);

const TcpNativeReadControlSchema = z.object({
  pause: nativeFunction,
  resume: nativeFunction,
  readOnce: nativeFunction,
  startTLS: nativeFunction,
});

const settled = async (call: () => unknown): Promise<void> => {
  await call();
};

export const readTcpNativeReadControl = (): TcpNativeReadControl => {
  const parsed = TcpNativeReadControlSchema.safeParse(Reflect.get(NativeModules, 'TcpSockets'));
  if (!parsed.success) {
    throw new TypeError('The react-native-tcp-socket native module is not available');
  }
  const native = parsed.data;
  return {
    pause: (id) => {
      Reflect.apply(native.pause, native, [id]);
    },
    resume: (id) => {
      Reflect.apply(native.resume, native, [id]);
    },
    readOnce: (id) => settled(() => Reflect.apply(native.readOnce, native, [id])),
    startTLS: (id, options) => settled(() => Reflect.apply(native.startTLS, native, [id, options])),
  };
};
