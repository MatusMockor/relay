import { HostSocketState } from './host-socket-state';
import type {
  RawConnectOptions,
  RawSocket,
  RawSocketEvent,
  RawSocketFactory,
  RawTlsOptions,
} from './raw-socket';
import { type NodeSocketError, type SocketTarget, toNodeSocketError } from './socket-errors';
import type { SocketLog, SocketToWorker } from './socket-protocol';

const RESET: NodeSocketError = { code: 'ECONNRESET', message: 'read ECONNRESET' };
const BAD_REPLY = 'Unexpected data in the STARTTLS reply';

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
    const connected: SocketToWorker = { type: 'connected', id, authorized: tls !== undefined };
    const raw = this.connect(id, target, tls, connected);
    this.sockets.set(id, new HostSocketState(target, raw, tls !== undefined));
  }

  reconnectWithTls(id: number, state: HostSocketState, tls: RawTlsOptions): void {
    const previous = state.raw;
    state.replaceRaw(this.connect(id, state.target, tls, { type: 'secured', id }));
    this.destroyQuietly(previous);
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
    connected: SocketToWorker,
  ): RawSocket {
    const options: RawConnectOptions = tls === undefined ? target : { ...target, tls };
    const owned =
      (handle: (state: HostSocketState, value: unknown) => void) =>
      (value?: unknown): void => {
        const state = this.sockets.get(id);
        if (state?.raw === raw) {
          handle(state, value);
        }
      };
    const raw = this.factory.connect(
      options,
      owned((state) => {
        state.handshaking = false;
        this.post(connected);
      }),
    );
    const handlers: readonly (readonly [
      RawSocketEvent,
      (state: HostSocketState, value: unknown) => void,
    ])[] = [
      [
        'data',
        (state, value) => {
          this.onData(id, state, value);
        },
      ],
      [
        'error',
        (state, value) => {
          this.onError(id, state, value);
        },
      ],
      [
        'close',
        (state) => {
          this.onClose(id, state);
        },
      ],
      [
        'drain',
        () => {
          this.post({ type: 'drain', id });
        },
      ],
    ];
    handlers.forEach(([event, handle]) => {
      raw.on(event, owned(handle));
    });
    return raw;
  }

  private onData(id: number, state: HostSocketState, value: unknown): void {
    if (!(value instanceof Uint8Array)) {
      this.fail(id, state, { code: 'EPROTO', message: 'Unexpected socket data' });
      return;
    }
    this.post({ type: 'data', id, data: copyOf(value) });
    if (state.received(value) === 'invalid') {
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
