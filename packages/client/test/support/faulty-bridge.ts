import type { IpcResult, RelayBridge } from '@relay/shared/ipc';

export type Fault = (input: unknown) => Promise<IpcResult<unknown>> | null;

export interface FaultyBridge {
  readonly bridge: RelayBridge;
  readonly faults: Map<string, Fault>;
}

export const faultyBridge = (inner: RelayBridge): FaultyBridge => {
  const faults = new Map<string, Fault>();
  const bridge: RelayBridge = {
    invoke: (channel, ...args) => {
      const injected = faults.get(channel)?.(args[0]) ?? null;
      if (injected === null) {
        return inner.invoke(channel, ...args);
      }
      return injected as Promise<IpcResult<never>>;
    },
    subscribe: (channel, handlers, ...args) => inner.subscribe(channel, handlers, ...args),
  };
  return { bridge, faults };
};
