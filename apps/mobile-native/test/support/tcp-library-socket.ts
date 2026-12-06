import { NativeModules } from 'react-native';
import type { FakeTcpNative } from './fake-tcp-socket';

interface NativeEvents {
  emit(event: string, body: object): void;
}

interface LibrarySocket {
  readonly _id: number;
}

export interface ConnectedLibrarySocket {
  readonly socket: LibrarySocket;
  written(msgId: number, err?: string): void;
}

export const connectedLibrarySocket = (native: FakeTcpNative): ConnectedLibrarySocket => {
  Reflect.set(NativeModules, 'TcpSockets', {
    ...native.module,
    addListener: jest.fn(),
    removeListeners: jest.fn(),
  });
  const loaded: { socket?: LibrarySocket; events?: NativeEvents } = {};
  jest.isolateModules(() => {
    const globals = jest.requireActual<{ nativeEventEmitter: NativeEvents }>(
      'react-native-tcp-socket/src/Globals',
    );
    const Socket = jest.requireActual<{ default: new () => LibrarySocket }>(
      'react-native-tcp-socket/src/Socket',
    ).default;
    const socket = new Socket();
    Reflect.apply(Reflect.get(socket, '_registerEvents') as () => void, socket, []);
    globals.nativeEventEmitter.emit('connect', { id: socket._id, connection: {} });
    Object.assign(loaded, { socket, events: globals.nativeEventEmitter });
  });
  expect(loaded.socket).toBeDefined();
  expect(loaded.events).toBeDefined();
  const { socket, events } = loaded as Required<typeof loaded>;
  return {
    socket,
    written: (msgId, err) => {
      events.emit('written', { id: socket._id, msgId, ...(err === undefined ? {} : { err }) });
    },
  };
};
