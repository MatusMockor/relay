import type {
  OnHandshakeDoneOrWritesQueuedBehindIt,
  RawConnectOptions,
  RawSocket,
  RawSocketEvent,
  RawSocketFactory,
  RawTlsOptions,
} from '@relay/react-native-node/sockets';
import TcpSocket from 'react-native-tcp-socket';
import { z } from 'zod';
import { type IosExactLeafPin, iosExactLeafPinOf, iosTlsVerifiedPeer } from './ios-tls-peer-name';
import { readTcpNativeReadControl, type TcpNativeReadControl } from './tcp-native-read-control';

interface TcpEventSocket {
  on(event: string, listener: (value?: unknown) => void): unknown;
  write(data: Uint8Array): unknown;
  end(): unknown;
  destroy(): unknown;
}

type TcpTlsConnectOptions = { readonly host: string; readonly port: number } & IosExactLeafPin;

const SocketIdSchema = z.object({ _id: z.number().int() });

const writesAlreadyQueueBehindTheTlsHandshake = (
  onEncryptedWrites: OnHandshakeDoneOrWritesQueuedBehindIt,
): void => {
  onEncryptedWrites();
};

class TcpRawSocket implements RawSocket {
  private nativePaused = false;
  private readOutstanding = true;
  private flowWanted = true;

  constructor(
    private readonly socket: TcpEventSocket,
    private readonly native: TcpNativeReadControl,
    private readonly id: number,
    private readonly connectHost: string,
  ) {
    socket.on('data', () => {
      this.nativeReadCompleted();
    });
  }

  write(data: Uint8Array): void {
    this.socket.write(data);
  }

  holdReads(): void {
    this.flowWanted = false;
    if (this.nativePaused) {
      return;
    }
    this.native.pause(this.id);
    this.nativePaused = true;
  }

  readNext(): void {
    if (this.readOutstanding) {
      return;
    }
    this.native.resume(this.id);
    this.native.pause(this.id);
    this.nativePaused = true;
    this.readOutstanding = true;
  }

  releaseReads(): void {
    this.flowWanted = true;
    this.resumeWhenNoReadOutstanding();
  }

  startTls(options: RawTlsOptions, onEncryptedWrites: OnHandshakeDoneOrWritesQueuedBehindIt): void {
    iosTlsVerifiedPeer(this.connectHost, options.servername);
    this.native.startTLS(this.id, iosExactLeafPinOf(options.pinnedCertificatePem));
    writesAlreadyQueueBehindTheTlsHandshake(onEncryptedWrites);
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

  private nativeReadCompleted(): void {
    this.readOutstanding = !this.nativePaused;
    if (this.flowWanted) {
      this.resumeWhenNoReadOutstanding();
    }
  }

  private resumeWhenNoReadOutstanding(): void {
    if (!this.nativePaused || this.readOutstanding) {
      return;
    }
    this.native.resume(this.id);
    this.nativePaused = false;
    this.readOutstanding = true;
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
    const { _id: id } = SocketIdSchema.parse(socket);
    return new TcpRawSocket(socket, native, id, options.host);
  }
}
