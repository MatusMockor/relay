import TcpSocket from 'react-native-tcp-socket';
import { NativeModules } from 'react-native';
import { toNodeSocketError } from '@relay/react-native-node/sockets';
import { type FakeJsSocket, fakeJsSocket } from '../../../test/support/fake-tcp-socket';
import { TcpRawSocketFactory } from '../tcp-raw-socket-factory';

jest.mock('react-native-tcp-socket', () => ({
  __esModule: true,
  default: { createConnection: jest.fn(), connectTLS: jest.fn(), TLSSocket: jest.fn() },
}));

const TARGET = { host: 'imap.example.com', port: 143 };

describe('TcpRawSocketFactory with malformed native data', () => {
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
    Reflect.set(NativeModules, 'TcpSockets', native);
  });

  const connectPlain = () => new TcpRawSocketFactory().connect(TARGET, () => undefined);

  it('fails the socket with EPROTO instead of throwing out of the data event', () => {
    const raw = connectPlain();
    const received: unknown[] = [];
    const errors: unknown[] = [];
    raw.on('data', (value) => received.push(value));
    raw.on('error', (error) => errors.push(error));

    expect(() => {
      js.emit('data', 42, false);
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

    js.emit('data', { bytes: [1] }, false);
    raw.readNext();

    expect(native.resume.mock.calls).toEqual([[7]]);
  });

  it('keeps forwarding base64 string chunks', () => {
    const raw = connectPlain();
    const received: unknown[] = [];
    raw.on('data', (value) => received.push(value));

    js.emit('data', 'AQI=', true);

    expect(received).toEqual(['AQI=']);
    expect(js.destroy).not.toHaveBeenCalled();
  });
});
