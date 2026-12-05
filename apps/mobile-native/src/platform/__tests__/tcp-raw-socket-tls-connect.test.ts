import TcpSocket from 'react-native-tcp-socket';
import { toNodeSocketError } from '@relay/react-native-node/sockets';
import { ServernameIsNotTheIosVerifiedConnectHostError } from '../ios-tls-peer-name';
import { TcpRawSocketFactory } from '../tcp-raw-socket-factory';
import type { FakeTcpNative } from '../../../test/support/fake-tcp-socket';
import { installFakeTcp } from '../../../test/support/tcp-raw-socket-harness';

jest.mock('react-native-tcp-socket', () => ({
  __esModule: true,
  default: { createConnection: jest.fn(), connectTLS: jest.fn(), TLSSocket: jest.fn() },
}));

const PEM = '-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----\n';

describe('TcpRawSocketFactory TLS connects', () => {
  const library = jest.mocked(TcpSocket);
  let native: FakeTcpNative;

  beforeEach(() => {
    jest.clearAllMocks();
    ({ native } = installFakeTcp());
  });

  const connectPlain = () =>
    new TcpRawSocketFactory().connect({ host: 'imap.example.com', port: 143 }, () => undefined);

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
    expect(native.module.startTLS).not.toHaveBeenCalled();
    expect(verified).not.toHaveBeenCalled();
  });

  it('never turns off certificate verification', () => {
    new TcpRawSocketFactory().connect(
      { host: 'imap.example.com', port: 993, tls: { servername: 'imap.example.com' } },
      () => undefined,
    );
    const raw = connectPlain();
    raw.holdReads();
    native.deliver('AQ==');
    raw.startTls({ servername: 'imap.example.com', pinnedCertificatePem: PEM }, () => undefined);

    const tlsOptions = [
      library.connectTLS.mock.calls[0]?.[0],
      native.module.startTLS.mock.calls[0]?.[1],
    ];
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
});
