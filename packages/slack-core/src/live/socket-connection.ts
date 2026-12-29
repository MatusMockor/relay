import { type RawData, WebSocket } from 'ws';
import { readFrame } from './socket-frames';
import { SocketHeartbeat } from './socket-heartbeat';

export interface SocketConnectionHandlers {
  onHello(): void;
  onPayload(payload: unknown): void;
  onDisconnect(reason: string): void;
  onClosed(): void;
}

export interface SocketConnectionOptions {
  readonly helloTimeoutMs: number;
  readonly pingIntervalMs: number;
  readonly now: () => number;
}

const MAX_FRAME_BYTES = 5 * 1024 * 1024;

const textOf = (data: RawData): string => {
  if (Array.isArray(data)) {
    return Buffer.concat(data).toString('utf8');
  }
  return Buffer.isBuffer(data) ? data.toString('utf8') : Buffer.from(data).toString('utf8');
};

export class SocketConnection {
  private readonly socket: WebSocket;
  private readonly helloTimer: NodeJS.Timeout;
  private heartbeat: SocketHeartbeat | null = null;

  constructor(
    url: URL,
    private readonly handlers: SocketConnectionHandlers,
    options: SocketConnectionOptions,
  ) {
    this.socket = new WebSocket(url, {
      followRedirects: false,
      handshakeTimeout: options.helloTimeoutMs,
      maxPayload: MAX_FRAME_BYTES,
      perMessageDeflate: false,
    });
    this.helloTimer = setTimeout(() => {
      this.socket.terminate();
    }, options.helloTimeoutMs);
    this.socket.on('open', () => {
      this.heartbeat = new SocketHeartbeat(this.socket, {
        intervalMs: options.pingIntervalMs,
        now: options.now,
      });
    });
    this.socket.on('message', (data) => {
      this.receive(textOf(data));
    });
    this.socket.on('error', () => {
      this.socket.terminate();
    });
    this.socket.on('close', () => {
      clearTimeout(this.helloTimer);
      this.heartbeat?.stop();
      handlers.onClosed();
    });
  }

  close(): void {
    this.socket.close(1000);
  }

  terminate(): void {
    this.socket.terminate();
  }

  private receive(raw: string): void {
    const frame = readFrame(raw);
    if (frame.kind === 'hello') {
      clearTimeout(this.helloTimer);
      this.handlers.onHello();
      return;
    }
    if (frame.kind === 'disconnect') {
      this.handlers.onDisconnect(frame.reason);
      return;
    }
    if (frame.kind === 'unknown') {
      return;
    }
    this.acknowledge(frame.envelopeId);
    this.handlers.onPayload(frame.payload);
  }

  private acknowledge(envelopeId: string): void {
    if (this.socket.readyState !== WebSocket.OPEN) {
      return;
    }
    this.socket.send(JSON.stringify({ envelope_id: envelopeId }), () => undefined);
  }
}
