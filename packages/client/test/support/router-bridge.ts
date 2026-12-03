import type { IpcInvokeRouter, IpcStreamRouter } from '@relay/local-runtime/ipc';
import type {
  IpcResult,
  IpcStreamHandlers,
  IpcStreamMessage,
  RelayBridge,
} from '@relay/shared/ipc';

type AnyHandlers = IpcStreamHandlers<unknown>;

const deliver = (handlers: AnyHandlers, message: IpcStreamMessage): void => {
  if (message.kind === 'event') {
    handlers.onEvent(message.event);
    return;
  }
  if (message.kind === 'end') {
    handlers.onEnd?.();
    return;
  }
  handlers.onError?.(message.error);
};

export const createRouterBridge = (
  invokeRouter: IpcInvokeRouter,
  streamRouter: IpcStreamRouter,
): RelayBridge => {
  let streamCount = 0;

  const invoke = (channel: string, input: unknown) =>
    invokeRouter.dispatch({ channel, input }) as Promise<IpcResult<never>>;

  const subscribe = (channel: string, handlers: AnyHandlers, input: unknown) => {
    streamCount += 1;
    const streamId = `stream-${String(streamCount)}`;
    const started = streamRouter.start({ streamId, channel, input }, (message) => {
      deliver(handlers, message);
    });
    if (!started.ok) {
      handlers.onError?.(started.error);
    }
    return () => {
      streamRouter.cancel({ streamId });
    };
  };

  return {
    invoke: (channel, ...args) => invoke(channel, args[0]),
    subscribe: (channel, handlers, ...args) => subscribe(channel, handlers as AnyHandlers, args[0]),
  };
};
