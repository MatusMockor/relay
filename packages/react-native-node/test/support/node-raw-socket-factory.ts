import { EventEmitter } from 'node:events';
import net from 'node:net';
import tls from 'node:tls';
import type {
  RawConnectOptions,
  RawSocket,
  RawSocketEvent,
  RawSocketFactory,
  RawTlsOptions,
} from '../../src/sockets/raw-socket';

type ReadMode = 'flowing' | 'held' | 'next';

const connectTls = tls.connect;
const connectNet = net.connect;

const EVENTS: readonly RawSocketEvent[] = ['data', 'error', 'close'];

const nativeShaped = (event: RawSocketEvent, value: unknown): unknown =>
  event === 'data' && Buffer.isBuffer(value) ? value.toString('base64') : value;

const verification = (host: string, options: RawTlsOptions): tls.ConnectionOptions => {
  const servername = net.isIP(options.servername) === 0 ? options.servername : undefined;
  const pin = options.pinnedCertificatePem;
  if (pin === undefined) {
    return { host, servername, rejectUnauthorized: true };
  }
  return {
    host,
    servername,
    rejectUnauthorized: true,
    ca: [pin],
    checkServerIdentity: () => undefined,
  };
};

class NodeRawSocket implements RawSocket {
  private readonly events = new EventEmitter();
  private readonly forwarders = new Map<RawSocketEvent, (value?: unknown) => void>();
  private mode: ReadMode = 'flowing';

  constructor(
    private readonly host: string,
    private socket: net.Socket,
  ) {
    this.attach(socket);
  }

  write(base64: string, onWritten: (error?: Error) => void): void {
    this.socket.write(Buffer.from(base64, 'base64'), (error) => {
      onWritten(error ?? undefined);
    });
  }

  holdReads(): void {
    if (this.mode === 'flowing') {
      this.mode = 'next';
    }
  }

  readNext(): void {
    this.mode = 'next';
    this.socket.resume();
  }

  releaseReads(): void {
    this.mode = 'flowing';
    this.socket.resume();
  }

  startTls(options: RawTlsOptions, onPeerCertificateVerified: () => void): void {
    const plain = this.socket;
    this.forwarders.forEach((forward, event) => plain.off(event, forward));
    const secure = connectTls({ socket: plain, ...verification(this.host, options) });
    secure.once('secureConnect', onPeerCertificateVerified);
    this.socket = secure;
    this.attach(secure);
  }

  end(): void {
    this.socket.end();
  }

  destroy(): void {
    this.socket.destroy();
  }

  on(event: RawSocketEvent, listener: (value?: unknown) => void): void {
    this.events.on(event, listener);
  }

  private attach(socket: net.Socket): void {
    EVENTS.forEach((event) => {
      const forward = (value?: unknown): void => {
        this.afterData(event, socket);
        this.events.emit(event, nativeShaped(event, value));
      };
      this.forwarders.set(event, forward);
      socket.on(event, forward);
    });
    if (this.mode === 'held') {
      socket.pause();
    }
  }

  private afterData(event: RawSocketEvent, socket: net.Socket): void {
    if (event !== 'data' || this.mode !== 'next') {
      return;
    }
    this.mode = 'held';
    socket.pause();
  }
}

export const nodeRawSocketFactory: RawSocketFactory = {
  connect: (
    { host, port, tls: tlsOptions }: RawConnectOptions,
    onConnect: () => void,
  ): RawSocket => {
    if (tlsOptions === undefined) {
      return new NodeRawSocket(host, connectNet({ host, port }, onConnect));
    }
    const socket = connectTls({ port, ...verification(host, tlsOptions) }, onConnect);
    return new NodeRawSocket(host, socket);
  },
};
