import TcpSocket from 'react-native-tcp-socket';
import { NativeModules } from 'react-native';
import { type RawSocket, toNodeSocketError } from '@relay/react-native-node/sockets';
import { TcpRawSocketFactory } from '../tcp-raw-socket-factory';
import {
  fakeJsSocket,
  type FakeJsSocket,
  type FakeTcpNative,
} from '../../../test/support/fake-tcp-socket';
import { connectedLibrarySocket } from '../../../test/support/tcp-library-socket';
import { installFakeTcp } from '../../../test/support/tcp-raw-socket-harness';

jest.mock('react-native-tcp-socket', () => ({
  __esModule: true,
  default: { createConnection: jest.fn(), connectTLS: jest.fn(), TLSSocket: jest.fn() },
}));

const errorFrom = (action: () => void): unknown => {
  try {
    action();
    return undefined;
  } catch (error) {
    return error;
  }
};

const nextError = (raw: RawSocket): Promise<unknown> =>
  new Promise((resolve) => {
    raw.on('error', resolve);
  });

const base64 = (text: string): string => Buffer.from(text, 'latin1').toString('base64');

const PEM = '-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----\n';
const TARGET = { host: 'imap.example.com', port: 143 };

describe('TcpRawSocketFactory', () => {
  const library = jest.mocked(TcpSocket);
  let js: FakeJsSocket;
  let native: FakeTcpNative;

  beforeEach(() => {
    jest.clearAllMocks();
    ({ js, native } = installFakeTcp());
  });

  const connectPlain = () => new TcpRawSocketFactory().connect(TARGET, () => undefined);

  const afterStartTlsReply = () => {
    const raw = connectPlain();
    raw.holdReads();
    native.deliver(base64('A1 OK Begin TLS\r\n'));
    return raw;
  };

  it('takes native base64 chunks and holds reads without the JS pause buffer', () => {
    const raw = connectPlain();
    const received: unknown[] = [];
    raw.on('data', (value) => received.push(value));

    raw.holdReads();
    native.deliver('AQI=');

    expect(js.setEncoding).toHaveBeenCalledWith('base64');
    expect(native.log).toEqual(['pause']);
    expect(js.pause).not.toHaveBeenCalled();
    expect(received).toEqual(['AQI=']);
  });

  it('hands a base64 write to the library with the base64 encoding', () => {
    const onWritten = jest.fn();

    connectPlain().write('QUJD', onWritten);

    expect(js.write).toHaveBeenCalledWith('QUJD', 'base64', onWritten);
  });

  it('acknowledges a write when the native module reports it written', () => {
    const librarySocket = connectedLibrarySocket(native);
    library.createConnection.mockReturnValue(
      librarySocket.socket as unknown as ReturnType<typeof library.createConnection>,
    );
    const raw = connectPlain();
    const written = jest.fn();
    const failed = jest.fn();

    raw.write('QUJD', written);
    raw.write('REVG', failed);
    const [first, second] = native.module.write.mock.calls.map(([, , msgId]) => msgId);
    librarySocket.written(first ?? -1);
    librarySocket.written(first ?? -1);
    librarySocket.written(second ?? -1, 'Broken pipe');

    expect(native.module.write.mock.calls.map(([, data]) => data)).toEqual(['QUJD', 'REVG']);
    expect(written.mock.calls).toEqual([[]]);
    expect(failed.mock.calls).toEqual([[new Error('Broken pipe')]]);
  });

  it('reads exactly one more chunk', () => {
    const raw = connectPlain();
    raw.holdReads();
    native.deliver('AQ==');

    raw.readNext();
    raw.readNext();

    expect(native.log).toEqual(['pause', 'readOnce']);
    expect(js.resume).not.toHaveBeenCalled();
  });

  it('never queues a second native read while one is pending', () => {
    const raw = connectPlain();
    raw.holdReads();

    raw.readNext();
    raw.releaseReads();

    expect(native.log).toEqual(['pause']);
    native.deliver('AQ==');
    expect(native.log).toEqual(['pause', 'resume']);
  });

  it('starts TLS after a reply split over several reads', async () => {
    const raw = connectPlain();
    const errors: unknown[] = [];
    raw.on('error', (error) => errors.push(error));
    raw.holdReads();
    native.deliver(base64('A1 O'));
    raw.readNext();
    native.deliver(base64('K Begin TLS\r\n'));

    raw.startTls({ servername: 'imap.example.com' }, () => undefined);
    await Promise.resolve();

    expect(native.log).toEqual(['pause', 'readOnce', 'startTLS']);
    expect(native.module.startTLS).toHaveBeenCalledWith(7, {});
    expect(errors).toEqual([]);
  });

  it('starts TLS on the same socket id with the pin as ca', () => {
    const raw = afterStartTlsReply();

    raw.startTls({ servername: 'imap.example.com', pinnedCertificatePem: PEM }, jest.fn());

    expect(native.module.startTLS).toHaveBeenCalledWith(7, { ca: PEM });
    expect(library.TLSSocket).not.toHaveBeenCalled();
  });

  it('starts TLS without a pin against the system trust store', () => {
    afterStartTlsReply().startTls({ servername: 'imap.example.com' }, () => undefined);

    expect(native.module.startTLS).toHaveBeenCalledWith(7, {});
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
    native.deliverBeforePauseApplied('AQ==');

    raw.readNext();

    expect(native.log).toEqual(['pause']);

    native.deliver('Ag==');
    raw.readNext();

    expect(native.log).toEqual(['pause', 'readOnce']);
  });

  it('refuses to start TLS while a plaintext read is still outstanding', () => {
    const raw = connectPlain();
    raw.holdReads();
    native.deliverBeforePauseApplied('AQ==');

    const failure = errorFrom(() => {
      raw.startTls({ servername: 'imap.example.com' }, () => undefined);
    });

    expect(String(failure)).toMatch(/plaintext read is still outstanding/);
    expect(toNodeSocketError(failure, TARGET).code).toBe('EPROTO');

    native.deliver('Ag==');

    expect(native.module.startTLS).not.toHaveBeenCalled();
  });

  it('fails the upgrade when native startTLS refuses', async () => {
    const raw = afterStartTlsReply();
    const verified = jest.fn();
    const failure = nextError(raw);
    native.refuseStartTls();

    raw.startTls({ servername: 'imap.example.com' }, verified);

    expect(toNodeSocketError(await failure, TARGET).code).toBe('EPROTO');
    js.emit('connect');
    expect(js.destroy).toHaveBeenCalledTimes(1);
    expect(verified).not.toHaveBeenCalled();
  });

  it('fails the socket when native readOnce rejects', async () => {
    const raw = connectPlain();
    const failure = nextError(raw);
    raw.holdReads();
    native.deliver('AQ==');
    native.failReadOnce();

    raw.readNext();

    expect(toNodeSocketError(await failure, TARGET).code).toBe('EPROTO');
    expect(js.destroy).toHaveBeenCalledTimes(1);
  });

  it('destroys the native socket when its handle is malformed', () => {
    const malformed = { ...fakeJsSocket(), _id: 'x' };
    library.createConnection.mockReturnValue(
      malformed as unknown as ReturnType<typeof library.createConnection>,
    );

    expect(() => connectPlain()).toThrow();
    expect(malformed.destroy).toHaveBeenCalledTimes(1);
  });

  it('fails the connect when the native module is missing', () => {
    Reflect.set(NativeModules, 'TcpSockets', undefined);

    expect(() => connectPlain()).toThrow(TypeError);
  });

  it('fails when the native module has no readOnce', () => {
    const { pause, resume, startTLS } = native.module;
    Reflect.set(NativeModules, 'TcpSockets', { pause, resume, startTLS });

    expect(() => connectPlain()).toThrow(
      new TypeError('The react-native-tcp-socket native module is not available'),
    );
    expect(library.createConnection).not.toHaveBeenCalled();
  });
});
