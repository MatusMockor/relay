import { NativeModules } from 'react-native';

interface DataEvent {
  readonly id: number;
  readonly data: unknown;
  readonly nextReadQueued: boolean;
}

interface LibrarySocket {
  readonly _id: number;
  setEncoding(encoding: string): unknown;
  emit(event: 'connect'): unknown;
  on(event: 'data', listener: (value: unknown, nextReadQueued: unknown) => void): unknown;
}

type SocketClass = new () => LibrarySocket;
type TlsSocketClass = new (socket: LibrarySocket, options: object) => LibrarySocket;

interface Library {
  readonly Socket: SocketClass;
  readonly TLSSocket: TlsSocketClass;
  readonly emitNative: (event: DataEvent) => void;
}

const NATIVE_CHUNK = Buffer.from([0, 255, 13, 10]).toString('base64');

const loadLibrary = (): Library => {
  Reflect.set(NativeModules, 'TcpSockets', {
    addListener: jest.fn(),
    removeListeners: jest.fn(),
    startTLS: jest.fn(),
  });
  const loaded: Partial<Library> = {};
  jest.isolateModules(() => {
    const globals = jest.requireActual<{
      nativeEventEmitter: { emit(event: string, body: DataEvent): void };
    }>('react-native-tcp-socket/src/Globals');
    Object.assign(loaded, {
      Socket: jest.requireActual<{ default: SocketClass }>('react-native-tcp-socket/src/Socket')
        .default,
      TLSSocket: jest.requireActual<{ default: TlsSocketClass }>(
        'react-native-tcp-socket/src/TLSSocket',
      ).default,
      emitNative: (event: DataEvent) => {
        globals.nativeEventEmitter.emit('data', event);
      },
    });
  });
  expect(loaded.Socket).toBeDefined();
  expect(loaded.TLSSocket).toBeDefined();
  expect(loaded.emitNative).toBeDefined();
  return loaded as Library;
};

const listening = (socket: LibrarySocket): LibrarySocket => {
  Reflect.apply(Reflect.get(socket, '_registerEvents') as () => void, socket, []);
  return socket;
};

describe('react-native-tcp-socket data events', () => {
  it('hands the native base64 string over unchanged when the encoding is base64', () => {
    const library = loadLibrary();
    const socket = listening(new library.Socket());
    socket.setEncoding('base64');
    const received: unknown[][] = [];
    socket.on('data', (value, nextReadQueued) => received.push([value, nextReadQueued]));

    library.emitNative({ id: socket._id, data: NATIVE_CHUNK, nextReadQueued: true });

    expect(received).toEqual([[NATIVE_CHUNK, true]]);
    expect(Reflect.get(socket, '_bytesRead')).toBe(4);
  });

  it('passes a non-string native value on without counting or decoding it', () => {
    const library = loadLibrary();
    const socket = listening(new library.Socket());
    socket.setEncoding('base64');
    const received: unknown[][] = [];
    socket.on('data', (value, nextReadQueued) => received.push([value, nextReadQueued]));

    expect(() => {
      library.emitNative({ id: socket._id, data: 42, nextReadQueued: false });
    }).not.toThrow();

    expect(received).toEqual([[42, false]]);
    expect(Reflect.get(socket, '_bytesRead')).toBe(0);
  });

  it('still decodes into bytes without an encoding', () => {
    const library = loadLibrary();
    const socket = listening(new library.Socket());
    const received: unknown[] = [];
    socket.on('data', (value) => received.push(value));

    library.emitNative({ id: socket._id, data: NATIVE_CHUNK, nextReadQueued: false });

    expect(received).toHaveLength(1);
    expect([...Buffer.from(received[0] as Uint8Array)]).toEqual([0, 255, 13, 10]);
  });

  it('delivers TLS data once, without the inner socket decoding it again', () => {
    const library = loadLibrary();
    const inner = listening(new library.Socket());
    const innerReceived: unknown[] = [];
    inner.on('data', (value) => innerReceived.push(value));
    const tls = new library.TLSSocket(inner, {});
    inner.emit('connect');
    tls.setEncoding('base64');
    const received: unknown[] = [];
    tls.on('data', (value) => received.push(value));

    library.emitNative({ id: tls._id, data: NATIVE_CHUNK, nextReadQueued: true });

    expect(tls._id).toBe(inner._id);
    expect(received).toEqual([NATIVE_CHUNK]);
    expect(innerReceived).toEqual([]);
  });
});
