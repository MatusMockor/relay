import type {
  OnPeerCertificateVerified,
  OnWritten,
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
import {
  MalformedSocketDataError,
  NativeSocketRefusedError,
  PlaintextReadOutstandingError,
} from './tcp-socket-errors';

interface TcpEventSocket {
  setEncoding(encoding: 'base64'): unknown;
  on(event: string, listener: (value?: unknown, extra?: unknown) => void): unknown;
  emit(event: 'error', error: Error): unknown;
  write(data: string, encoding: 'base64', callback: OnWritten): unknown;
  end(): unknown;
  destroy(): unknown;
}

const SocketIdSchema = z.object({ _id: z.number().int() });

class TcpRawSocket implements RawSocket {
  private readonly reads: NativeReadGate;
  private onPeerCertificateVerified: OnPeerCertificateVerified | undefined;

  constructor(
    private readonly socket: TcpEventSocket,
    private readonly native: TcpNativeReadControl,
    private readonly id: number,
    private readonly connectHost: string,
  ) {
    this.reads = new NativeReadGate(native, id, (cause) => {
      this.fail(new NativeSocketRefusedError('readOnce', cause));
    });
    socket.setEncoding('base64');
    socket.on('data', (chunk, nextReadQueued) => {
      this.reads.readCompleted(nextReadQueued);
      if (typeof chunk !== 'string') {
        this.fail(new MalformedSocketDataError());
      }
    });
    socket.on('connect', () => {
      this.nativeHandshakeVerified();
    });
  }

  write(base64: string, onWritten: OnWritten): void {
    this.socket.write(base64, 'base64', onWritten);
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
    this.native
      .startTLS(this.id, iosExactLeafPinOf(options.pinnedCertificatePem))
      .catch((cause: unknown) => {
        this.onPeerCertificateVerified = undefined;
        this.fail(new NativeSocketRefusedError('startTLS', cause));
      });
  }

  end(): void {
    this.socket.end();
  }

  destroy(): void {
    this.socket.destroy();
  }

  on(event: RawSocketEvent, listener: (value?: unknown) => void): void {
    if (event !== 'data') {
      this.socket.on(event, listener);
      return;
    }
    this.socket.on('data', (chunk) => {
      if (typeof chunk !== 'string') {
        return;
      }
      listener(chunk);
    });
  }

  private fail(error: Error): void {
    this.socket.destroy();
    this.socket.emit('error', error);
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
): { readonly host: string; readonly port: number } & IosExactLeafPin => ({
  host: iosTlsVerifiedPeer(host, tls.servername).connectHostIsThePeerName,
  port,
  ...iosExactLeafPinOf(tls.pinnedCertificatePem),
});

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
