import type {
  RawConnectOptions,
  RawSocket,
  RawSocketEvent,
  RawSocketFactory,
  RawTlsOptions,
} from '../../src/sockets/raw-socket';

type Listener = (value?: unknown) => void;
type OnWritten = (error?: Error) => void;

export type ScriptedCall =
  | { readonly method: 'connect'; readonly options: RawConnectOptions }
  | { readonly method: 'write'; readonly text: string }
  | { readonly method: 'startTls'; readonly options: RawTlsOptions }
  | { readonly method: 'holdReads' | 'readNext' | 'releaseReads' | 'end' | 'destroy' };

export interface ScriptedRawSocket extends RawSocketFactory {
  readonly calls: ScriptedCall[];
  readonly written: string[];
  methods(): string[];
  connectNow(): void;
  secureNow(): void;
  push(text: string): void;
  pushNative(value: unknown): void;
  heldWrites(): number;
  acknowledgeWrites(count: number): void;
  failWrite(error: Error): void;
  fail(error: unknown): void;
  close(): void;
}

export type ScriptedFailure = 'connect' | 'on' | 'readNext';

export interface ScriptedRawSocketOptions {
  readonly throwOn?: ScriptedFailure;
}

interface ScriptedConnection {
  readonly listeners: Map<RawSocketEvent, Listener[]>;
  readonly onConnect: () => void;
}

const NATIVE_FAILURES: Readonly<Record<ScriptedFailure, string>> = {
  connect: 'Connection refused',
  on: 'Socket is closed',
  readNext: 'Socket is closed',
};

const failNatively = (throwOn: ScriptedFailure | undefined, method: ScriptedFailure): void => {
  if (throwOn === method) {
    throw new Error(NATIVE_FAILURES[method]);
  }
};

export const scriptedRawSocket = ({
  throwOn,
}: ScriptedRawSocketOptions = {}): ScriptedRawSocket => {
  const calls: ScriptedCall[] = [];
  const written: string[] = [];
  const connections: ScriptedConnection[] = [];
  const secureCallbacks: (() => void)[] = [];
  const held: OnWritten[] = [];
  const emit = (event: RawSocketEvent, value?: unknown): void => {
    const latest = connections.at(-1);
    (latest?.listeners.get(event) ?? []).forEach((listener) => {
      listener(value);
    });
  };
  const record =
    (method: 'holdReads' | 'readNext' | 'releaseReads' | 'end' | 'destroy') => (): void => {
      calls.push({ method });
    };
  return {
    calls,
    written,
    methods: () => calls.map((call) => call.method),
    connect: (options, onConnect): RawSocket => {
      calls.push({ method: 'connect', options });
      failNatively(throwOn, 'connect');
      const listeners = new Map<RawSocketEvent, Listener[]>();
      connections.push({ listeners, onConnect });
      return {
        write: (base64, onWritten) => {
          written.push(base64);
          held.push(onWritten);
          calls.push({ method: 'write', text: Buffer.from(base64, 'base64').toString('latin1') });
        },
        holdReads: record('holdReads'),
        readNext: () => {
          failNatively(throwOn, 'readNext');
          calls.push({ method: 'readNext' });
        },
        releaseReads: record('releaseReads'),
        startTls: (tlsOptions, onPeerCertificateVerified) => {
          calls.push({ method: 'startTls', options: tlsOptions });
          secureCallbacks.push(onPeerCertificateVerified);
        },
        end: record('end'),
        destroy: record('destroy'),
        on: (event, listener) => {
          failNatively(throwOn, 'on');
          listeners.set(event, [...(listeners.get(event) ?? []), listener]);
        },
      };
    },
    connectNow: () => {
      connections.at(-1)?.onConnect();
    },
    secureNow: () => {
      secureCallbacks.at(-1)?.();
    },
    push: (text) => {
      emit('data', Buffer.from(text, 'latin1').toString('base64'));
    },
    pushNative: (value) => {
      emit('data', value);
    },
    heldWrites: () => held.length,
    acknowledgeWrites: (count) => {
      held.splice(0, count).forEach((onWritten) => {
        onWritten();
      });
    },
    failWrite: (error) => {
      held.shift()?.(error);
    },
    fail: (error) => {
      emit('error', error);
    },
    close: () => {
      emit('close');
    },
  };
};
