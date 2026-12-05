import { NativeModules } from 'react-native';

interface LibrarySocket {
  readonly _id: number;
  readOnce(): Promise<void>;
  startTLS(options: object): Promise<void>;
  emit(event: 'connect'): unknown;
  on(event: 'error', listener: (error: unknown) => void): unknown;
}

type SocketClass = new () => LibrarySocket;
type TlsSocketClass = new (socket: LibrarySocket, options: object) => LibrarySocket;

interface Library {
  readonly Socket: SocketClass;
  readonly TLSSocket: TlsSocketClass;
}

interface NativeReadModule {
  readonly addListener: jest.Mock;
  readonly removeListeners: jest.Mock;
  readonly readOnce: jest.Mock<Promise<void>, [number]>;
  readonly startTLS: jest.Mock<Promise<void>, [number, object]>;
}

const PEM = '-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----\n';

const loadLibrary = (native: NativeReadModule): Library => {
  Reflect.set(NativeModules, 'TcpSockets', native);
  const loaded: Partial<Library> = {};
  jest.isolateModules(() => {
    Object.assign(loaded, {
      Socket: jest.requireActual<{ default: SocketClass }>('react-native-tcp-socket/src/Socket')
        .default,
      TLSSocket: jest.requireActual<{ default: TlsSocketClass }>(
        'react-native-tcp-socket/src/TLSSocket',
      ).default,
    });
  });
  expect(loaded.Socket).toBeDefined();
  expect(loaded.TLSSocket).toBeDefined();
  return loaded as Library;
};

const loadSocket = (native: NativeReadModule): SocketClass => loadLibrary(native).Socket;

const nativeRefusal = (): Error =>
  Object.assign(new Error('STARTTLS refused: a plaintext read is pending'), { code: 'EPROTO' });

const nativeModule = (overrides: Partial<NativeReadModule>): NativeReadModule => ({
  addListener: jest.fn(),
  removeListeners: jest.fn(),
  readOnce: jest.fn((_id: number) => Promise.resolve()),
  startTLS: jest.fn((_id: number, _options: object) => Promise.resolve()),
  ...overrides,
});

describe('react-native-tcp-socket read once', () => {
  it('readOnce resolves after the native call ran', async () => {
    const ran: number[] = [];
    const native = nativeModule({
      readOnce: jest.fn(
        (id: number) =>
          new Promise<void>((resolve) => {
            setTimeout(() => {
              ran.push(id);
              resolve();
            }, 0);
          }),
      ),
    });
    const socket = new (loadSocket(native))();

    await expect(socket.readOnce()).resolves.toBeUndefined();

    expect(native.readOnce).toHaveBeenCalledTimes(1);
    expect(ran).toEqual([socket._id]);
  });

  it('startTLS rejects with the native error', async () => {
    const refusal = nativeRefusal();
    const native = nativeModule({
      startTLS: jest.fn((_id: number, _options: object) => Promise.reject(refusal)),
    });
    const socket = new (loadSocket(native))();

    await expect(socket.startTLS({ ca: PEM })).rejects.toBe(refusal);

    expect(native.startTLS).toHaveBeenCalledWith(socket._id, { ca: PEM });
  });

  it('emits a refused startTLS of a wrapped socket as an error instead of an unhandled rejection', async () => {
    const refusal = nativeRefusal();
    const library = loadLibrary(
      nativeModule({
        startTLS: jest.fn((_id: number, _options: object) => Promise.reject(refusal)),
      }),
    );
    const inner = new library.Socket();
    const tls = new library.TLSSocket(inner, {});
    const failure = new Promise<unknown>((resolve) => {
      tls.on('error', resolve);
    });
    inner.emit('connect');

    await expect(failure).resolves.toBe(refusal);
  });
});
