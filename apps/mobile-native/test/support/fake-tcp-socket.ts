type Listener = (value?: unknown, extra?: unknown) => void;

export interface FakeJsSocket {
  readonly _id: number;
  readonly setEncoding: jest.Mock;
  readonly pause: jest.Mock;
  readonly resume: jest.Mock;
  readonly write: jest.Mock;
  readonly end: jest.Mock;
  readonly destroy: jest.Mock;
  on(event: string, listener: Listener): void;
  emit(event: string, value?: unknown, extra?: unknown): void;
}

export const fakeJsSocket = (): FakeJsSocket => {
  const listeners = new Map<string, Listener[]>();
  return {
    _id: 7,
    setEncoding: jest.fn(),
    pause: jest.fn(),
    resume: jest.fn(),
    write: jest.fn(),
    end: jest.fn(),
    destroy: jest.fn(),
    on: (event, listener) => {
      listeners.set(event, [...(listeners.get(event) ?? []), listener]);
    },
    emit: (event, value, extra) => {
      (listeners.get(event) ?? []).forEach((listener) => {
        listener(value, extra);
      });
    },
  };
};

export interface FakeTcpNativeModule {
  readonly pause: jest.Mock<void, [number]>;
  readonly resume: jest.Mock<void, [number]>;
  readonly readOnce: jest.Mock<Promise<void>, [number]>;
  readonly startTLS: jest.Mock<Promise<void>, [number, object]>;
  readonly write: jest.Mock<void, [number, string, number]>;
}

export interface FakeTcpNative {
  readonly module: FakeTcpNativeModule;
  readonly log: string[];
  deliver(chunk: unknown): void;
  deliverBeforePauseApplied(chunk: unknown): void;
  refuseStartTls(): void;
  failReadOnce(): void;
}

const nativeRefusal = (message: string): Error =>
  Object.assign(new Error(message), { code: 'EPROTO' });

export const fakeTcpNative = (socket: FakeJsSocket): FakeTcpNative => {
  const state = { paused: false, readPending: true, refuseStartTls: false, failReadOnce: false };
  const log: string[] = [];
  const enqueueRead = (): void => {
    state.readPending = true;
  };
  const module: FakeTcpNativeModule = {
    pause: jest.fn((_id: number) => {
      log.push('pause');
      state.paused = true;
    }),
    resume: jest.fn((_id: number) => {
      log.push('resume');
      if (state.paused) {
        enqueueRead();
      }
      state.paused = false;
    }),
    readOnce: jest.fn((_id: number) => {
      log.push('readOnce');
      if (state.failReadOnce) {
        return Promise.reject(nativeRefusal('no client found with id 7'));
      }
      enqueueRead();
      return Promise.resolve();
    }),
    startTLS: jest.fn((_id: number, _options: object) => {
      log.push('startTLS');
      if (state.readPending || state.refuseStartTls) {
        return Promise.reject(nativeRefusal('STARTTLS refused: a plaintext read is pending'));
      }
      return Promise.resolve();
    }),
    write: jest.fn((_id: number, _base64: string, _msgId: number): void => undefined),
  };
  return {
    module,
    log,
    deliver: (chunk) => {
      expect(state.readPending).toBe(true);
      state.readPending = !state.paused;
      socket.emit('data', chunk, state.readPending);
    },
    deliverBeforePauseApplied: (chunk) => {
      expect(state.readPending).toBe(true);
      socket.emit('data', chunk, true);
    },
    refuseStartTls: () => {
      state.refuseStartTls = true;
    },
    failReadOnce: () => {
      state.failReadOnce = true;
    },
  };
};
