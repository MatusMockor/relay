import { NativeModules } from 'react-native';

interface LibrarySocket {
  readonly _id: number;
  readOnce(): Promise<void>;
  startTLS(options: object): Promise<void>;
}

type SocketClass = new () => LibrarySocket;

interface NativeReadModule {
  readonly addListener: jest.Mock;
  readonly removeListeners: jest.Mock;
  readonly readOnce: jest.Mock<Promise<void>, [number]>;
  readonly startTLS: jest.Mock<Promise<void>, [number, object]>;
}

const PEM = '-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----\n';

const loadSocket = (native: NativeReadModule): SocketClass => {
  Reflect.set(NativeModules, 'TcpSockets', native);
  const loaded: { Socket?: SocketClass } = {};
  jest.isolateModules(() => {
    loaded.Socket = jest.requireActual<{ default: SocketClass }>(
      'react-native-tcp-socket/src/Socket',
    ).default;
  });
  expect(loaded.Socket).toBeDefined();
  return loaded.Socket as SocketClass;
};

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
    const refusal = Object.assign(new Error('STARTTLS refused: a native read is pending'), {
      code: 'EPROTO',
    });
    const native = nativeModule({
      startTLS: jest.fn((_id: number, _options: object) => Promise.reject(refusal)),
    });
    const socket = new (loadSocket(native))();

    await expect(socket.startTLS({ ca: PEM })).rejects.toBe(refusal);

    expect(native.startTLS).toHaveBeenCalledWith(socket._id, { ca: PEM });
  });
});
