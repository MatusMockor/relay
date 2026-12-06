import type { Channel, ChannelListener } from './channel';

export interface InProcessChannelOptions {
  readonly clone?: <T>(value: T) => T;
}

export interface InProcessChannelPair<A, B> {
  readonly core: Channel<A>;
  readonly app: Channel<B>;
}

const keepReference = <T>(value: T): T => value;

const endpoint = <Outgoing>(
  own: Set<ChannelListener>,
  peer: Set<ChannelListener>,
  clone: <T>(value: T) => T,
): Channel<Outgoing> => ({
  post: (message) => {
    const copy = clone(message);
    queueMicrotask(() => {
      [...peer].forEach((listener) => {
        listener(copy);
      });
    });
    return true;
  },
  onMessage: (listener) => {
    own.add(listener);
    return () => {
      own.delete(listener);
    };
  },
});

export const createInProcessChannelPair = <A, B>(
  options: InProcessChannelOptions = {},
): InProcessChannelPair<A, B> => {
  const clone = options.clone ?? keepReference;
  const coreListeners = new Set<ChannelListener>();
  const appListeners = new Set<ChannelListener>();
  return {
    core: endpoint<A>(coreListeners, appListeners, clone),
    app: endpoint<B>(appListeners, coreListeners, clone),
  };
};
