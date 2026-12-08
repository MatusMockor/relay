import { Base64ChunkSchema, base64ByteLength } from './base64-chunk';
import { connectRawSocket, type RawSocketListener } from './connect-raw-socket';
import { HostSocketState } from './host-socket-state';
import type { RawConnectOptions, RawSocket, RawSocketFactory, RawTlsOptions } from './raw-socket';
import {
  type NodeSocketError,
  nativeWriteError,
  type SocketTarget,
  toNodeSocketError,
} from './socket-errors';
import type { SocketLog, SocketToWorker } from './socket-protocol';

const RESET: NodeSocketError = { code: 'ECONNRESET', message: 'read ECONNRESET' };
const BAD_REPLY = 'Unexpected data in the STARTTLS reply';
const PENDING_AT_RECONNECT: NodeSocketError = {
  code: 'EPROTO',
  message: 'Plaintext write still pending at the TLS reconnect',
};
const POST_LOST: NodeSocketError = {
  code: 'EPIPE',
  message: 'A socket message to the worker could not be posted',
};

type SocketHandler = (state: HostSocketState, value: unknown) => void;

export class HostConnections {
  private readonly sockets = new Map<number, HostSocketState>();

  constructor(
    private readonly factory: RawSocketFactory,
    private readonly post: (message: SocketToWorker) => boolean,
    private readonly log: SocketLog,
  ) {}

  get(id: number): HostSocketState | undefined {
    return this.sockets.get(id);
  }

  open(
    id: number,
    target: SocketTarget,
    tls: RawTlsOptions | undefined,
    peerName: string | undefined,
  ): void {
    const secure = tls !== undefined;
    try {
      this.connect(id, target, tls, this.reportConnected(id, secure), (raw) => {
        this.sockets.set(id, new HostSocketState(target, raw, secure, peerName));
      });
    } catch (error) {
      this.notify({ type: 'error', id, ...toNodeSocketError(error, target) });
      this.notify({ type: 'closed', id });
    }
  }

  send(id: number, state: HostSocketState, data: string): boolean {
    const bytes = base64ByteLength(data);
    return state.send(data, (raw, error) => {
      this.written(id, raw, bytes, error);
    });
  }

  reconnectWithTls(id: number, state: HostSocketState, tls: RawTlsOptions): void {
    if (state.writesPending) {
      this.fail(id, state, PENDING_AT_RECONNECT);
      return;
    }
    const previous = state.raw;
    const onConnect = (current: HostSocketState): void => {
      this.peerVerified(id, current);
    };
    this.connect(id, state.target, tls, onConnect, (raw) => {
      state.replaceRaw(raw);
    });
    this.destroyQuietly(previous);
  }

  startTls(id: number, state: HostSocketState, tls: RawTlsOptions): void {
    const raw = state.raw;
    state.beginTls();
    const onVerified = this.guarded(id, (current) => {
      this.peerVerified(id, current);
    });
    raw.startTls(tls, () => {
      onVerified(raw);
    });
    state.releaseUpgradeHold();
  }

  destroy(id: number, state: HostSocketState): void {
    this.sockets.delete(id);
    state.raw.destroy();
  }

  fail(id: number, state: HostSocketState, error: NodeSocketError): void {
    this.sockets.delete(id);
    this.notify({ type: 'error', id, ...error });
    this.destroyQuietly(state.raw);
    this.notify({ type: 'closed', id });
  }

  closeAll(): void {
    const states = [...this.sockets.values()];
    this.sockets.clear();
    states.forEach((state) => {
      this.destroyQuietly(state.raw);
    });
  }

  private connect(
    id: number,
    target: SocketTarget,
    tls: RawTlsOptions | undefined,
    onConnect: SocketHandler,
    install: (raw: RawSocket) => void,
  ): void {
    const options: RawConnectOptions = tls === undefined ? target : { ...target, tls };
    const on = (handle: SocketHandler): RawSocketListener => this.guarded(id, handle);
    const events = {
      data: on((state, value) => {
        this.onData(id, state, value);
      }),
      error: on((state, value) => {
        this.onError(id, state, value);
      }),
      close: on((state) => {
        this.onClose(id, state);
      }),
    };
    connectRawSocket(this.factory, options, { connect: on(onConnect), events }, install);
  }

  private guarded(id: number, handle: SocketHandler): RawSocketListener {
    return (raw, value) => {
      const state = this.sockets.get(id);
      if (state?.raw !== raw) {
        return;
      }
      try {
        handle(state, value);
      } catch (error) {
        this.fail(id, state, toNodeSocketError(error, state.target));
      }
    };
  }

  private reportConnected(id: number, authorized: boolean): SocketHandler {
    return (state) => {
      state.handshaking = false;
      this.notify({ type: 'connected', id, authorized });
    };
  }

  private peerVerified(id: number, state: HostSocketState): void {
    if (state.errored) {
      return;
    }
    state.flushWritesAfterVerifiedHandshake();
    this.notify({ type: 'secured', id });
  }

  private onData(id: number, state: HostSocketState, value: unknown): void {
    const chunk = Base64ChunkSchema.safeParse(value);
    if (!chunk.success) {
      this.fail(id, state, { code: 'EPROTO', message: 'Unexpected socket data' });
      return;
    }
    const { forward, invalid } = state.received(chunk.data);
    if (forward.length > 0) {
      this.notify({ type: 'data', id, data: forward });
    }
    if (invalid) {
      this.fail(id, state, { code: 'EPROTO', message: BAD_REPLY });
    }
  }

  private written(id: number, raw: RawSocket, bytes: number, error: Error | undefined): void {
    const state = this.sockets.get(id);
    if (state?.raw !== raw || state.errored) {
      return;
    }
    if (error !== undefined) {
      this.fail(id, state, nativeWriteError(error));
      return;
    }
    this.acknowledge(id, bytes);
  }

  private acknowledge(id: number, bytes: number): void {
    if (bytes > 0) {
      this.notify({ type: 'written', id, bytes });
    }
  }

  private onError(id: number, state: HostSocketState, value: unknown): void {
    if (state.errored) {
      return;
    }
    state.errored = true;
    this.notify({ type: 'error', id, ...toNodeSocketError(value, state.target) });
  }

  private onClose(id: number, state: HostSocketState): void {
    this.sockets.delete(id);
    if (!state.errored && state.handshaking) {
      this.notify({ type: 'error', id, ...RESET });
    }
    this.notify({ type: 'closed', id });
  }

  private notify(message: SocketToWorker): void {
    if (this.posted(message)) {
      return;
    }
    const { id } = message;
    const state = this.sockets.get(id);
    if (state === undefined) {
      return;
    }
    this.sockets.delete(id);
    this.posted({ type: 'error', id, ...POST_LOST });
    this.posted({ type: 'closed', id });
    this.destroyQuietly(state.raw);
  }

  private posted(message: SocketToWorker): boolean {
    if (this.post(message)) {
      return true;
    }
    this.log(
      'warn',
      `Failed to post the socket ${message.type} message for socket ${String(message.id)}`,
    );
    return false;
  }

  private destroyQuietly(raw: RawSocket): void {
    try {
      raw.destroy();
    } catch (error) {
      this.log('warn', `Socket destroy failed: ${String(error)}`);
    }
  }
}
