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
