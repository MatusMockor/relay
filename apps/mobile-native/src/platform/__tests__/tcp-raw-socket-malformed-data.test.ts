import { toNodeSocketError } from '@relay/react-native-node/sockets';
import type { FakeJsSocket, FakeTcpNative } from '../../../test/support/fake-tcp-socket';
import { installFakeTcp } from '../../../test/support/tcp-raw-socket-harness';
import { TcpRawSocketFactory } from '../tcp-raw-socket-factory';

jest.mock('react-native-tcp-socket', () => ({
  __esModule: true,
  default: { createConnection: jest.fn(), connectTLS: jest.fn(), TLSSocket: jest.fn() },
}));

const TARGET = { host: 'imap.example.com', port: 143 };

describe('TcpRawSocketFactory with malformed native data', () => {
  let js: FakeJsSocket;
  let native: FakeTcpNative;

  beforeEach(() => {
    jest.clearAllMocks();
    ({ js, native } = installFakeTcp());
  });

  const connectPlain = () => new TcpRawSocketFactory().connect(TARGET, () => undefined);

  it('fails the socket with EPROTO instead of throwing out of the data event', () => {
    const raw = connectPlain();
    const received: unknown[] = [];
    const errors: unknown[] = [];
    raw.on('data', (value) => received.push(value));
    raw.on('error', (error) => errors.push(error));

    expect(() => {
      native.deliver(42);
    }).not.toThrow();

    expect(received).toEqual([]);
    expect(js.destroy).toHaveBeenCalledTimes(1);
    expect(errors).toHaveLength(1);
    expect(toNodeSocketError(errors[0], TARGET).code).toBe('EPROTO');
  });

  it('still completes the native read for the read gate', () => {
    const raw = connectPlain();
    raw.on('error', () => undefined);
    raw.holdReads();

    native.deliver({ bytes: [1] });
    raw.readNext();

    expect(native.log).toEqual(['pause', 'readOnce']);
  });

  it('keeps forwarding base64 string chunks', () => {
    const raw = connectPlain();
    const received: unknown[] = [];
    raw.on('data', (value) => received.push(value));

    native.deliver('AQI=');

    expect(received).toEqual(['AQI=']);
    expect(js.destroy).not.toHaveBeenCalled();
  });
});
