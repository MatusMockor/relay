import type { ApiErrorBody } from '@relay/shared/api';
import type {
  IpcInvokeArgs,
  IpcInvokeChannel,
  IpcInvokeOutput,
  IpcResult,
  IpcStreamArgs,
  IpcStreamChannel,
  IpcStreamEvent,
  IpcStreamHandlers,
  IpcStreamMessage,
  IpcUnsubscribe,
  RelayBridge,
} from '@relay/shared/ipc';
import { safePost } from '../channel/safe-post';
import type { MailPageResult } from '../mail/mail-page-result';
import type { MobileRequest } from '../protocol/mobile-request';
import type { ToCore } from '../protocol/to-core';

export const CORE_NOT_RUNNING: ApiErrorBody = {
  code: 'internal',
  message: 'Jadro aplikácie nebeží.',
};

export const TRANSPORT_LOST: ApiErrorBody = {
  code: 'internal',
  message: 'Spojenie s jadrom aplikácie sa prerušilo.',
};

const POST_FAILED: ApiErrorBody = {
  code: 'internal',
  message: 'Požiadavku sa nepodarilo odoslať jadru aplikácie.',
};

type AnyHandlers = IpcStreamHandlers<unknown>;

const CARRIES_CALLER_INPUT: ReadonlySet<ToCore['type']> = new Set([
  'invoke',
  'mobile.invoke',
  'stream.start',
]);
type Settle = (result: IpcResult<unknown>) => void;

const failure = (error: ApiErrorBody): IpcResult<never> => ({ ok: false, error });

const callSafely = (callback: () => void): void => {
  try {
    callback();
  } catch {
    return;
  }
};

const failLater = (handlers: AnyHandlers, error: ApiErrorBody): IpcUnsubscribe => {
  queueMicrotask(() => {
    callSafely(() => {
      handlers.onError?.(error);
    });
  });
  return () => undefined;
};

export class TransportRelayBridge implements RelayBridge {
  private readonly pending = new Map<number, Settle>();
  private readonly streams = new Map<string, AnyHandlers>();
  private nextId = 1;
  private halted = false;

  constructor(private readonly post: (message: ToCore) => void) {}

  invoke<C extends IpcInvokeChannel>(
    channel: C,
    ...args: IpcInvokeArgs<C>
  ): Promise<IpcResult<IpcInvokeOutput<C>>> {
    return this.call((id) => ({
      type: 'invoke',
      id,
      envelope: { channel, input: args[0] },
    })) as Promise<IpcResult<IpcInvokeOutput<C>>>;
  }

  request(request: MobileRequest): Promise<IpcResult<MailPageResult>> {
    return this.call((id) => ({ type: 'mobile.invoke', id, request })) as Promise<
      IpcResult<MailPageResult>
    >;
  }

  subscribe<C extends IpcStreamChannel>(
    channel: C,
    handlers: IpcStreamHandlers<IpcStreamEvent<C>>,
    ...args: IpcStreamArgs<C>
  ): IpcUnsubscribe {
    return this.open(channel, handlers as AnyHandlers, args[0]);
  }

  settle(id: number, result: IpcResult<unknown>): void {
    const resolve = this.pending.get(id);
    if (resolve === undefined) {
      return;
    }
    this.pending.delete(id);
    resolve(result);
  }

  deliver(message: IpcStreamMessage): void {
    const handlers = this.streams.get(message.streamId);
    if (handlers === undefined) {
      return;
    }
    if (message.kind === 'event') {
      callSafely(() => {
        handlers.onEvent(message.event);
      });
      return;
    }
    this.streams.delete(message.streamId);
    if (message.kind === 'end') {
      callSafely(() => {
        handlers.onEnd?.();
      });
      return;
    }
    callSafely(() => {
      handlers.onError?.(message.error);
    });
  }

  dropStream(streamId: string, error: ApiErrorBody): void {
    const handlers = this.streams.get(streamId);
    if (handlers === undefined) {
      return;
    }
    this.streams.delete(streamId);
    this.send({ type: 'stream.cancel', envelope: { streamId } });
    callSafely(() => {
      handlers.onError?.(error);
    });
  }

  isRunning(): boolean {
    return !this.halted;
  }

  transportLost(): void {
    this.stop(TRANSPORT_LOST);
  }

  halt(): void {
    this.stop(CORE_NOT_RUNNING);
  }

  private stop(error: ApiErrorBody): void {
    this.halted = true;
    const pending = [...this.pending.values()];
    const streams = [...this.streams.values()];
    this.pending.clear();
    this.streams.clear();
    pending.forEach((resolve) => {
      resolve(failure(error));
    });
    streams.forEach((handlers) => {
      callSafely(() => {
        handlers.onError?.(error);
      });
    });
  }

  private call(message: (id: number) => ToCore): Promise<IpcResult<unknown>> {
    if (this.halted) {
      return Promise.resolve(failure(CORE_NOT_RUNNING));
    }
    const id = this.nextId++;
    return new Promise((resolve) => {
      this.pending.set(id, resolve);
      if (this.send(message(id))) {
        return;
      }
      this.pending.delete(id);
      resolve(failure(POST_FAILED));
    });
  }

  private open(channel: string, handlers: AnyHandlers, input: unknown): IpcUnsubscribe {
    if (this.halted) {
      return failLater(handlers, CORE_NOT_RUNNING);
    }
    const streamId = `stream-${String(this.nextId++)}`;
    this.streams.set(streamId, handlers);
    if (!this.send({ type: 'stream.start', envelope: { streamId, channel, input } })) {
      this.streams.delete(streamId);
      return failLater(handlers, POST_FAILED);
    }
    return () => {
      if (!this.streams.delete(streamId)) {
        return;
      }
      this.send({ type: 'stream.cancel', envelope: { streamId } });
    };
  }

  private send(message: ToCore): boolean {
    if (safePost(this.post, message)) {
      return true;
    }
    if (!CARRIES_CALLER_INPUT.has(message.type)) {
      this.transportLost();
    }
    return false;
  }
}
