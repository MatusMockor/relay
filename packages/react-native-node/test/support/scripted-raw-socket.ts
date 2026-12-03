import type {
  RawConnectOptions,
  RawSocket,
  RawSocketEvent,
  RawSocketFactory,
  RawTlsOptions,
} from '../../src/sockets/raw-socket';

type Listener = (value?: unknown) => void;

export type ScriptedCall =
  | { readonly method: 'connect'; readonly options: RawConnectOptions }
  | { readonly method: 'write'; readonly text: string }
  | { readonly method: 'startTls'; readonly options: RawTlsOptions }
  | { readonly method: 'holdReads' | 'readNext' | 'releaseReads' | 'end' | 'destroy' };

export interface ScriptedRawSocket extends RawSocketFactory {
  readonly calls: ScriptedCall[];
  methods(): string[];
  connectNow(): void;
  secureNow(): void;
  push(text: string): void;
  fail(error: unknown): void;
  close(): void;
}

interface ScriptedConnection {
  readonly listeners: Map<RawSocketEvent, Listener[]>;
  readonly onConnect: () => void;
}

export const scriptedRawSocket = (): ScriptedRawSocket => {
  const calls: ScriptedCall[] = [];
  const connections: ScriptedConnection[] = [];
  const secureCallbacks: (() => void)[] = [];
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
    methods: () => calls.map((call) => call.method),
    connect: (options, onConnect): RawSocket => {
      calls.push({ method: 'connect', options });
      const listeners = new Map<RawSocketEvent, Listener[]>();
      connections.push({ listeners, onConnect });
      return {
        write: (data) => {
          calls.push({ method: 'write', text: Buffer.from(data).toString('latin1') });
        },
        holdReads: record('holdReads'),
        readNext: record('readNext'),
        releaseReads: record('releaseReads'),
        startTls: (tlsOptions, onEncryptedWrites) => {
          calls.push({ method: 'startTls', options: tlsOptions });
          secureCallbacks.push(onEncryptedWrites);
        },
        end: record('end'),
        destroy: record('destroy'),
        on: (event, listener) => {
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
      emit('data', Buffer.from(text, 'latin1'));
    },
    fail: (error) => {
      emit('error', error);
    },
    close: () => {
      emit('close');
    },
  };
};
