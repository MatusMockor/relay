import type { Channel, ChannelListener, FromCore, ToCore } from '@relay/mobile-core';
import { scheduleOnRN, scheduleOnRuntime, type WorkletRuntime } from 'react-native-worklets';

export interface WorkerAppChannel {
  readonly channel: Channel<ToCore>;
  readonly receive: (message: unknown) => void;
}

const CORE_INBOX = '__relayCoreInbox';

const fanOut = (listeners: Set<ChannelListener>, message: unknown): void => {
  [...listeners].forEach((listener) => {
    try {
      listener(message);
    } catch {
      return;
    }
  });
};

const subscribe = (listeners: Set<ChannelListener>, listener: ChannelListener): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

function deliverToCore(message: unknown): void {
  'worklet';
  try {
    const inbox: unknown = Reflect.get(globalThis, CORE_INBOX);
    if (typeof inbox === 'function') {
      Reflect.apply(inbox, undefined, [message]);
    }
  } catch (error) {
    const log: unknown = Reflect.get(globalThis, '__relayNativeLog');
    if (typeof log === 'function') {
      Reflect.apply(log, undefined, ['error', `Failed to deliver a message: ${String(error)}`]);
    }
  }
}

export const createWorkerAppChannel = (runtime: WorkletRuntime): WorkerAppChannel => {
  const listeners = new Set<ChannelListener>();
  return {
    channel: {
      post: (message) => {
        scheduleOnRuntime(runtime, deliverToCore, message);
        return true;
      },
      onMessage: (listener) => subscribe(listeners, listener),
    },
    receive: (message) => {
      fanOut(listeners, message);
    },
  };
};

export const createWorkerCoreChannel = (toApp: (message: unknown) => void): Channel<FromCore> => {
  const listeners = new Set<ChannelListener>();
  Reflect.set(globalThis, CORE_INBOX, (message: unknown) => {
    fanOut(listeners, message);
  });
  return {
    post: (message) => {
      scheduleOnRN(toApp, message);
      return true;
    },
    onMessage: (listener) => subscribe(listeners, listener),
  };
};
