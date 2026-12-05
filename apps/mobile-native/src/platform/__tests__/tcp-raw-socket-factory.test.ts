import TcpSocket from 'react-native-tcp-socket';
import { NativeModules } from 'react-native';
import { toNodeSocketError } from '@relay/react-native-node/sockets';
import { ServernameIsNotTheIosVerifiedConnectHostError } from '../ios-tls-peer-name';
import { TcpRawSocketFactory } from '../tcp-raw-socket-factory';

jest.mock('react-native-tcp-socket', () => ({
  __esModule: true,
  default: { createConnection: jest.fn(), connectTLS: jest.fn(), TLSSocket: jest.fn() },
}));

type Listener = (value?: unknown, extra?: unknown) => void;

interface FakeJsSocket {
  readonly _id: number;
  readonly setEncoding: jest.Mock;
  readonly pause: jest.Mock;
  readonly resume: jest.Mock;
  readonly write: jest.Mock;
  readonly end: jest.Mock;
  readonly destroy: jest.Mock;
  on(event: string, listener: Listener): void;
  emit(event: string, value?: unknown, extra?: unknown): void;
}

const fakeJsSocket = (): FakeJsSocket => {
  const listeners = new Map<string, Listener[]>();
  return {
    _id: 7,
    setEncoding: jest.fn(),
    pause: jest.fn(),
    resume: jest.fn(),
    write: jest.fn(),
    end: jest.fn(),
    destroy: jest.fn(),
    on: (event, listener) => {
      listeners.set(event, [...(listeners.get(event) ?? []), listener]);
    },
    emit: (event, value, extra) => {
      (listeners.get(event) ?? []).forEach((listener) => {
        listener(value, extra);
      });
    },
  };
};

const errorFrom = (action: () => void): unknown => {
  try {
    action();
    return undefined;
  } catch (error) {
    return error;
  }
};

const PEM = '-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----\n';

describe('TcpRawSocketFactory', () => {
  const library = jest.mocked(TcpSocket);
  const native = {
    pause: jest.fn<undefined, [number]>(),
    resume: jest.fn<undefined, [number]>(),
    startTLS: jest.fn<undefined, [number, object]>(),
  };
  let js: FakeJsSocket;

  beforeEach(() => {
    jest.clearAllMocks();
    js = fakeJsSocket();
    library.createConnection.mockReturnValue(
      js as unknown as ReturnType<typeof library.createConnection>,
    );
    library.connectTLS.mockReturnValue(js as unknown as ReturnType<typeof library.connectTLS>);
    Reflect.set(NativeModules, 'TcpSockets', native);
  });

  const connectPlain = () =>
    new TcpRawSocketFactory().connect({ host: 'imap.example.com', port: 143 }, () => undefined);

  const afterStartTlsReply = () => {
    const raw = connectPlain();
    raw.holdReads();
    js.emit('data', new Uint8Array([1]), false);
    return raw;
  };

  it('takes native base64 chunks and holds reads without the JS pause buffer', () => {
    const raw = connectPlain();
    const received: unknown[] = [];
    raw.on('data', (value) => received.push(value));

    raw.holdReads();
    js.emit('data', 'AQI=');

    expect(js.setEncoding).toHaveBeenCalledWith('base64');
    expect(native.pause).toHaveBeenCalledWith(7);
    expect(js.pause).not.toHaveBeenCalled();
    expect(received).toEqual(['AQI=']);
  });

  it('reads exactly one more chunk', () => {
    const raw = connectPlain();
    raw.holdReads();
    js.emit('data', new Uint8Array([1]));
    native.pause.mockClear();

    raw.readNext();

    expect(native.resume.mock.calls).toEqual([[7]]);
    expect(native.pause.mock.calls).toEqual([[7]]);
    expect(native.resume.mock.invocationCallOrder[0]).toBeLessThan(
      native.pause.mock.invocationCallOrder[0] ?? 0,
    );
    expect(js.resume).not.toHaveBeenCalled();
  });

  it('never queues a second native read while one is pending', () => {
    const raw = connectPlain();
    raw.holdReads();

    raw.readNext();
    raw.releaseReads();

    expect(native.resume).not.toHaveBeenCalled();
    js.emit('data', new Uint8Array([1]));
    expect(native.resume.mock.calls).toEqual([[7]]);
  });

  it('starts TLS on the same socket id with the pin as ca', () => {
    const raw = afterStartTlsReply();
    const verified = jest.fn();

    raw.startTls({ servername: 'imap.example.com', pinnedCertificatePem: PEM }, verified);

    expect(native.startTLS).toHaveBeenCalledWith(7, { ca: PEM });
    expect(library.TLSSocket).not.toHaveBeenCalled();
  });

  it('reports the upgrade only when native signals the verified handshake', () => {
    const raw = afterStartTlsReply();
    const verified = jest.fn();
    js.emit('connect');

    raw.startTls({ servername: 'imap.example.com' }, verified);

    expect(verified).not.toHaveBeenCalled();

    js.emit('connect');
    js.emit('connect');

    expect(verified).toHaveBeenCalledTimes(1);
  });

  it('trusts the native report that a read was queued before the pause took effect', () => {
    const raw = connectPlain();
    raw.holdReads();
    js.emit('data', new Uint8Array([1]), true);

    raw.readNext();

    expect(native.resume).not.toHaveBeenCalled();

    js.emit('data', new Uint8Array([2]), false);
    raw.readNext();

    expect(native.resume.mock.calls).toEqual([[7]]);
  });

  it('refuses to start TLS while a plaintext read is still outstanding', () => {
    const raw = connectPlain();
    raw.holdReads();
    js.emit('data', new Uint8Array([1]), true);

    const failure = errorFrom(() => {
      raw.startTls({ servername: 'imap.example.com' }, () => undefined);
    });

    expect(String(failure)).toMatch(/plaintext read is still outstanding/);
    expect(toNodeSocketError(failure, { host: 'imap.example.com', port: 143 }).code).toBe('EPROTO');

    js.emit('data', new Uint8Array([2]), false);

    expect(native.startTLS).not.toHaveBeenCalled();
  });

  it('destroys the native socket when its handle is malformed', () => {
    const malformed = { ...fakeJsSocket(), _id: 'x' };
    library.createConnection.mockReturnValue(
      malformed as unknown as ReturnType<typeof library.createConnection>,
    );

    expect(() => connectPlain()).toThrow();
    expect(malformed.destroy).toHaveBeenCalledTimes(1);
  });

  it('starts TLS without a pin against the system trust store', () => {
    afterStartTlsReply().startTls({ servername: 'imap.example.com' }, () => undefined);

    expect(native.startTLS).toHaveBeenCalledWith(7, {});
  });

  it('connects TLS with the pin', () => {
    const onConnect = jest.fn();

    new TcpRawSocketFactory().connect(
      {
        host: '127.0.0.1',
        port: 3993,
        tls: { servername: '127.0.0.1', pinnedCertificatePem: PEM },
      },
      onConnect,
    );

    expect(library.connectTLS).toHaveBeenCalledWith(
      { host: '127.0.0.1', port: 3993, ca: PEM },
      onConnect,
    );
    expect(library.createConnection).not.toHaveBeenCalled();
  });

  it('connects plain TCP without TLS options', () => {
    const onConnect = jest.fn();

    new TcpRawSocketFactory().connect({ host: 'imap.example.com', port: 143 }, onConnect);

    expect(library.createConnection).toHaveBeenCalledWith(
      { host: 'imap.example.com', port: 143 },
      onConnect,
    );
  });

  it('refuses a TLS connect whose servername is not the connect host iOS verifies', () => {
    const connect = () =>
      new TcpRawSocketFactory().connect(
        { host: '203.0.113.7', port: 993, tls: { servername: 'imap.example.com' } },
        () => undefined,
      );

    expect(connect).toThrow(ServernameIsNotTheIosVerifiedConnectHostError);
    expect(connect).toThrow(/imap\.example\.com/);
    expect(library.connectTLS).not.toHaveBeenCalled();
  });

  it('accepts a servername that differs from the connect host only by case or a trailing dot', () => {
    new TcpRawSocketFactory().connect(
      { host: 'IMAP.Example.com', port: 993, tls: { servername: 'imap.example.com.' } },
      () => undefined,
    );

    expect(library.connectTLS).toHaveBeenCalledWith(
      { host: 'IMAP.Example.com', port: 993 },
      expect.any(Function),
    );
  });

  it('refuses STARTTLS whose servername is not the connect host iOS verifies', () => {
    const raw = connectPlain();
    const verified = jest.fn();

    expect(() => {
      raw.startTls({ servername: 'mail.other.example' }, verified);
    }).toThrow(ServernameIsNotTheIosVerifiedConnectHostError);
    expect(native.startTLS).not.toHaveBeenCalled();
    expect(verified).not.toHaveBeenCalled();
  });

  it('never turns off certificate verification', () => {
    new TcpRawSocketFactory().connect(
      { host: 'imap.example.com', port: 993, tls: { servername: 'imap.example.com' } },
      () => undefined,
    );
    afterStartTlsReply().startTls(
      { servername: 'imap.example.com', pinnedCertificatePem: PEM },
      () => undefined,
    );

    const tlsOptions = [library.connectTLS.mock.calls[0]?.[0], native.startTLS.mock.calls[0]?.[1]];
    expect(tlsOptions.map((options) => Object.keys(options ?? {}))).toEqual([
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

  it('fails the connect when the native module is missing', () => {
    Reflect.set(NativeModules, 'TcpSockets', undefined);

    expect(() => connectPlain()).toThrow(TypeError);
  });
});
