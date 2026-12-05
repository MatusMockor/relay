import type {
  OnPeerCertificateVerified,
  RawConnectOptions,
  RawSocket,
  RawSocketEvent,
  RawSocketFactory,
  RawTlsOptions,
} from '@relay/react-native-node/sockets';
import TcpSocket from 'react-native-tcp-socket';
import { z } from 'zod';
import { type IosExactLeafPin, iosExactLeafPinOf, iosTlsVerifiedPeer } from './ios-tls-peer-name';
import { NativeReadGate } from './native-read-gate';
import { readTcpNativeReadControl, type TcpNativeReadControl } from './tcp-native-read-control';

interface TcpEventSocket {
  setEncoding(encoding: 'base64'): unknown;
  on(event: string, listener: (value?: unknown, extra?: unknown) => void): unknown;
  write(data: Uint8Array): unknown;
  end(): unknown;
  destroy(): unknown;
}

type TcpTlsConnectOptions = { readonly host: string; readonly port: number } & IosExactLeafPin;

const SocketIdSchema = z.object({ _id: z.number().int() });

const PLAINTEXT_READ_OUTSTANDING =
  'STARTTLS refused: a plaintext read is still outstanding, so only injected bytes could follow';

class PlaintextReadOutstandingError extends Error {
  readonly code = 'EPROTO';

  constructor() {
    super(PLAINTEXT_READ_OUTSTANDING);
    this.name = 'PlaintextReadOutstandingError';
  }
}

class TcpRawSocket implements RawSocket {
  private readonly reads: NativeReadGate;
  private onPeerCertificateVerified: OnPeerCertificateVerified | undefined;

  constructor(
    private readonly socket: TcpEventSocket,
    private readonly native: TcpNativeReadControl,
    private readonly id: number,
    private readonly connectHost: string,
  ) {
    this.reads = new NativeReadGate(native, id);
    socket.setEncoding('base64');
    socket.on('data', (_chunk, nextReadQueued) => {
      this.reads.readCompleted(nextReadQueued);
    });
    socket.on('connect', () => {
      this.nativeHandshakeVerified();
    });
  }

  write(data: Uint8Array): void {
    this.socket.write(data);
  }

  holdReads(): void {
    this.reads.hold();
  }

  readNext(): void {
    this.reads.readNext();
  }

  releaseReads(): void {
    this.reads.release();
  }

  startTls(options: RawTlsOptions, onPeerCertificateVerified: OnPeerCertificateVerified): void {
    iosTlsVerifiedPeer(this.connectHost, options.servername);
    if (!this.reads.drained) {
      throw new PlaintextReadOutstandingError();
    }
    this.onPeerCertificateVerified = onPeerCertificateVerified;
    this.native.startTLS(this.id, iosExactLeafPinOf(options.pinnedCertificatePem));
  }

  end(): void {
    this.socket.end();
  }

  destroy(): void {
    this.socket.destroy();
  }

  on(event: RawSocketEvent, listener: (value?: unknown) => void): void {
    this.socket.on(event, listener);
  }

  private nativeHandshakeVerified(): void {
    const verified = this.onPeerCertificateVerified;
    this.onPeerCertificateVerified = undefined;
    verified?.();
  }
}

const tlsConnectOptions = (
  host: string,
  port: number,
  tls: RawTlsOptions,
): TcpTlsConnectOptions => {
  const peer = iosTlsVerifiedPeer(host, tls.servername);
  return {
    host: peer.connectHostIsThePeerName,
    port,
    ...iosExactLeafPinOf(tls.pinnedCertificatePem),
  };
};

const openSocket = (
  { host, port, tls }: RawConnectOptions,
  onConnect: () => void,
): TcpEventSocket =>
  tls === undefined
    ? TcpSocket.createConnection({ host, port }, onConnect)
    : TcpSocket.connectTLS(tlsConnectOptions(host, port, tls), onConnect);

export class TcpRawSocketFactory implements RawSocketFactory {
  connect(options: RawConnectOptions, onConnect: () => void): RawSocket {
    const native = readTcpNativeReadControl();
    const socket = openSocket(options, onConnect);
    const handle = SocketIdSchema.safeParse(socket);
    if (!handle.success) {
      socket.destroy();
      throw new TypeError('The react-native-tcp-socket socket has no numeric id');
    }
    return new TcpRawSocket(socket, native, handle.data._id, options.host);
  }
}
