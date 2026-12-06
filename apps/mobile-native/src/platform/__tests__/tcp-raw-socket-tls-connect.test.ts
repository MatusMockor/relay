import { NativeModules } from 'react-native';
import { type RawSocketFactory, toNodeSocketError } from '@relay/react-native-node/sockets';
import { ServernameIsNotTheIosVerifiedConnectHostError } from '../ios-tls-peer-name';

const PEM = '-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----\n';

interface NativeEvents {
  emit(event: string, body: object): void;
}

interface FakeTcpSocketsModule {
  readonly addListener: jest.Mock;
  readonly removeListeners: jest.Mock;
  readonly connect: jest.Mock<void, [number, string, number, object]>;
  readonly startTLS: jest.Mock<Promise<void>, [number, object]>;
  readonly readOnce: jest.Mock<Promise<void>, [number]>;
  readonly pause: jest.Mock<void, [number]>;
  readonly resume: jest.Mock<void, [number]>;
  readonly write: jest.Mock<void, [number, string, number]>;
  readonly end: jest.Mock<void, [number]>;
  readonly destroy: jest.Mock<void, [number]>;
}

type PeerNameError = typeof ServernameIsNotTheIosVerifiedConnectHostError;

interface PatchedLibrary {
  readonly native: FakeTcpSocketsModule;
  readonly factory: RawSocketFactory;
  readonly events: NativeEvents;
  readonly PeerNameMismatch: PeerNameError;
}

const fakeTcpSocketsModule = (): FakeTcpSocketsModule => ({
  addListener: jest.fn(),
  removeListeners: jest.fn(),
  connect: jest.fn((_id: number, _host: string, _port: number, _options: object) => undefined),
  startTLS: jest.fn((_id: number, _options: object) => Promise.resolve()),
  readOnce: jest.fn((_id: number) => Promise.resolve()),
  pause: jest.fn((_id: number) => undefined),
  resume: jest.fn((_id: number) => undefined),
  write: jest.fn((_id: number, _base64: string, _msgId: number) => undefined),
  end: jest.fn((_id: number) => undefined),
  destroy: jest.fn((_id: number) => undefined),
});

const loadPatchedLibrary = (): PatchedLibrary => {
  const native = fakeTcpSocketsModule();
  Reflect.set(NativeModules, 'TcpSockets', native);
  const loaded: {
    factory?: RawSocketFactory;
    events?: NativeEvents;
    PeerNameMismatch?: PeerNameError;
  } = {};
  jest.isolateModules(() => {
    const { TcpRawSocketFactory } = jest.requireActual<{
      TcpRawSocketFactory: new () => RawSocketFactory;
    }>('../tcp-raw-socket-factory');
    loaded.factory = new TcpRawSocketFactory();
    loaded.events = jest.requireActual<{ nativeEventEmitter: NativeEvents }>(
      'react-native-tcp-socket/src/Globals',
    ).nativeEventEmitter;
    loaded.PeerNameMismatch = jest.requireActual<{
      ServernameIsNotTheIosVerifiedConnectHostError: PeerNameError;
    }>('../ios-tls-peer-name').ServernameIsNotTheIosVerifiedConnectHostError;
  });
  expect(loaded.factory).toBeDefined();
  expect(loaded.events).toBeDefined();
  expect(loaded.PeerNameMismatch).toBeDefined();
  const { factory, events, PeerNameMismatch } = loaded as Required<typeof loaded>;
  return { native, factory, events, PeerNameMismatch };
};

const connectedId = (native: FakeTcpSocketsModule): number =>
  native.connect.mock.calls[0]?.[0] ?? -1;

describe('TcpRawSocketFactory TLS connects', () => {
  let library: PatchedLibrary;

  beforeEach(() => {
    library = loadPatchedLibrary();
  });

  const connectPlain = () =>
    library.factory.connect({ host: 'imap.example.com', port: 143 }, () => undefined);

  it('connects TLS with the pin and reports the connection once the native socket connects', () => {
    const { native, factory, events } = library;
    const onConnect = jest.fn();

    factory.connect(
      {
        host: '127.0.0.1',
        port: 3993,
        tls: { servername: '127.0.0.1', pinnedCertificatePem: PEM },
      },
      onConnect,
    );
    const id = connectedId(native);

    expect(native.connect).toHaveBeenCalledWith(id, '127.0.0.1', 3993, {
      host: '127.0.0.1',
      port: 3993,
      ca: PEM,
    });
    expect(native.startTLS).toHaveBeenCalledWith(id, { host: '127.0.0.1', port: 3993, ca: PEM });
    expect(onConnect).not.toHaveBeenCalled();

    events.emit('connect', { id, connection: {} });

    expect(onConnect).toHaveBeenCalledTimes(1);
  });

  it('connects plain TCP without TLS options', () => {
    const { native, factory, events } = library;
    const onConnect = jest.fn();

    factory.connect({ host: 'imap.example.com', port: 143 }, onConnect);
    const id = connectedId(native);
    events.emit('connect', { id, connection: {} });

    expect(native.connect).toHaveBeenCalledWith(id, 'imap.example.com', 143, {
      host: 'imap.example.com',
      port: 143,
    });
    expect(native.startTLS).not.toHaveBeenCalled();
    expect(onConnect).toHaveBeenCalledTimes(1);
  });

  it('refuses a TLS connect whose servername is not the connect host iOS verifies', () => {
    const connect = () =>
      library.factory.connect(
        { host: '203.0.113.7', port: 993, tls: { servername: 'imap.example.com' } },
        () => undefined,
      );

    expect(connect).toThrow(library.PeerNameMismatch);
    expect(connect).toThrow(/imap\.example\.com/);
    expect(library.native.connect).not.toHaveBeenCalled();
    expect(library.native.startTLS).not.toHaveBeenCalled();
  });

  it('accepts a servername that differs from the connect host only by case or a trailing dot', () => {
    library.factory.connect(
      { host: 'IMAP.Example.com', port: 993, tls: { servername: 'imap.example.com.' } },
      () => undefined,
    );

    expect(library.native.connect).toHaveBeenCalledWith(
      connectedId(library.native),
      'IMAP.Example.com',
      993,
      { host: 'IMAP.Example.com', port: 993 },
    );
  });

  it('refuses STARTTLS whose servername is not the connect host iOS verifies', () => {
    const raw = connectPlain();
    const verified = jest.fn();

    expect(() => {
      raw.startTls({ servername: 'mail.other.example' }, verified);
    }).toThrow(library.PeerNameMismatch);
    expect(library.native.startTLS).not.toHaveBeenCalled();
    expect(verified).not.toHaveBeenCalled();
  });

  it('never turns off certificate verification', () => {
    const { native, factory, events } = library;
    factory.connect(
      { host: 'imap.example.com', port: 993, tls: { servername: 'imap.example.com' } },
      () => undefined,
    );
    const raw = connectPlain();
    const plainId = native.connect.mock.calls[1]?.[0] ?? -1;
    raw.holdReads();
    events.emit('data', { id: plainId, data: 'AQ==', nextReadQueued: false });
    raw.startTls({ servername: 'imap.example.com', pinnedCertificatePem: PEM }, () => undefined);

    const tlsOptions = [
      native.connect.mock.calls[0]?.[3],
      native.startTLS.mock.calls[0]?.[1],
      native.startTLS.mock.calls[1]?.[1],
    ];
    expect(tlsOptions.map((options) => Object.keys(options ?? {}))).toEqual([
      ['host', 'port'],
      ['host', 'port'],
      ['ca'],
    ]);
  });

  it('reports a servername mismatch as a certificate name error', () => {
    const error = new ServernameIsNotTheIosVerifiedConnectHostError(
      '203.0.113.7',
      'imap.example.com',
    );

    expect(toNodeSocketError(error, { host: '203.0.113.7', port: 993 }).code).toBe(
      'ERR_TLS_CERT_ALTNAME_INVALID',
    );
  });
});
