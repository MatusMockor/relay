import type { RawConnectOptions, RawSocket, RawSocketEvent, RawSocketFactory } from './raw-socket';

export type RawSocketListener = (raw: RawSocket, value?: unknown) => void;

export interface RawSocketListeners {
  readonly connect: RawSocketListener;
  readonly events: Readonly<Record<RawSocketEvent, RawSocketListener>>;
}

const EVENTS: readonly RawSocketEvent[] = ['data', 'error', 'close', 'drain'];

export const connectRawSocket = (
  factory: RawSocketFactory,
  options: RawConnectOptions,
  listeners: RawSocketListeners,
  install: (raw: RawSocket) => void,
): void => {
  const slot: { raw: RawSocket | undefined; readonly early: (() => void)[] } = {
    raw: undefined,
    early: [],
  };
  const deliver =
    (listener: RawSocketListener) =>
    (value?: unknown): void => {
      const run = (): void => {
        if (slot.raw !== undefined) {
          listener(slot.raw, value);
        }
      };
      if (slot.raw === undefined) {
        slot.early.push(run);
        return;
      }
      run();
    };
  const raw = factory.connect(options, deliver(listeners.connect));
  EVENTS.forEach((event) => {
    raw.on(event, deliver(listeners.events[event]));
  });
  install(raw);
  slot.raw = raw;
  slot.early.splice(0).forEach((run) => {
    run();
  });
};
