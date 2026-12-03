import { connectRawSocket, type RawSocketListener } from './connect-raw-socket';
import { HostSocketState } from './host-socket-state';
import type { RawConnectOptions, RawSocket, RawSocketFactory, RawTlsOptions } from './raw-socket';
import { type NodeSocketError, type SocketTarget, toNodeSocketError } from './socket-errors';
import type { SocketLog, SocketToWorker } from './socket-protocol';

const RESET: NodeSocketError = { code: 'ECONNRESET', message: 'read ECONNRESET' };
const BAD_REPLY = 'Unexpected data in the STARTTLS reply';

type SocketHandler = (state: HostSocketState, value: unknown) => void;

const copyOf = (bytes: Uint8Array): ArrayBuffer => new Uint8Array(bytes).buffer;

export class HostConnections {
  private readonly sockets = new Map<number, HostSocketState>();

  constructor(
    private readonly factory: RawSocketFactory,
    private readonly post: (message: SocketToWorker) => void,
    private readonly log: SocketLog,
  ) {}

  get(id: number): HostSocketState | undefined {
    return this.sockets.get(id);
  }

  open(id: number, target: SocketTarget, tls: RawTlsOptions | undefined): void {
    const secure = tls !== undefined;
    try {
      this.connect(id, target, tls, this.reportConnected(id, secure), (raw) => {
        this.sockets.set(id, new HostSocketState(target, raw, secure));
      });
    } catch (error) {
      this.post({ type: 'error', id, ...toNodeSocketError(error, target) });
      this.post({ type: 'closed', id });
    }
  }

  reconnectWithTls(id: number, state: HostSocketState, tls: RawTlsOptions): void {
    const previous = state.raw;
    const onConnect = (current: HostSocketState): void => {
      current.handshaking = false;
      this.encrypted(id, current);
    };
    this.connect(id, state.target, tls, onConnect, (raw) => {
      state.replaceRaw(raw);
    });
    this.destroyQuietly(previous);
  }

  startTls(id: number, state: HostSocketState, tls: RawTlsOptions): void {
    const raw = state.raw;
    state.beginTls();
    const onEncrypted = this.guarded(id, (current) => {
      this.encrypted(id, current);
    });
    raw.startTls(tls, () => {
      onEncrypted(raw);
    });
    state.releaseUpgradeHold();
  }

  destroy(id: number, state: HostSocketState): void {
    this.sockets.delete(id);
    state.raw.destroy();
  }

  fail(id: number, state: HostSocketState, error: NodeSocketError): void {
    this.sockets.delete(id);
    this.post({ type: 'error', id, ...error });
    this.destroyQuietly(state.raw);
    this.post({ type: 'closed', id });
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
      drain: on(() => {
        this.post({ type: 'drain', id });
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
      this.post({ type: 'connected', id, authorized });
    };
  }

  private encrypted(id: number, state: HostSocketState): void {
    if (state.errored) {
      return;
    }
    state.encryptedWrites();
    this.post({ type: 'secured', id });
  }

  private onData(id: number, state: HostSocketState, value: unknown): void {
    if (!(value instanceof Uint8Array)) {
      this.fail(id, state, { code: 'EPROTO', message: 'Unexpected socket data' });
      return;
    }
    const { forward, invalid } = state.received(value);
    if (forward.byteLength > 0) {
      this.post({ type: 'data', id, data: copyOf(forward) });
    }
    if (invalid) {
      this.fail(id, state, { code: 'EPROTO', message: BAD_REPLY });
    }
  }

  private onError(id: number, state: HostSocketState, value: unknown): void {
    if (state.errored) {
      return;
    }
    state.errored = true;
    this.post({ type: 'error', id, ...toNodeSocketError(value, state.target) });
  }

  private onClose(id: number, state: HostSocketState): void {
    this.sockets.delete(id);
    if (!state.errored && state.handshaking) {
      this.post({ type: 'error', id, ...RESET });
    }
    this.post({ type: 'closed', id });
  }

  private destroyQuietly(raw: RawSocket): void {
    try {
      raw.destroy();
    } catch (error) {
      this.log('warn', `Socket destroy failed: ${String(error)}`);
    }
  }
}
