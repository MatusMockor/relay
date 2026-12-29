import type { ApiErrorBody } from '@relay/shared/api';
import type {
  IpcInvokeArgs,
  IpcInvokeChannel,
  IpcInvokeDefinition,
  IpcInvokeOutput,
  IpcResult,
  IpcStreamArgs,
  IpcStreamChannel,
  IpcStreamDefinition,
  IpcStreamEvent,
  IpcStreamHandlers,
  IpcStreamMessage,
  IpcUnsubscribe,
  RelayBridge,
} from '@relay/shared/ipc';
import { ipcInvokeChannels, ipcStreamChannels } from '@relay/shared/ipc';
import { safePost } from '../channel/safe-post';
import type { CoreLogLevel } from '../protocol/from-core';
import {
  MOBILE_RESULT_SCHEMAS,
  type MobileRequest,
  type MobileResult,
} from '../protocol/mobile-request';
import type { ToCore } from '../protocol/to-core';
import { describeIssues, type PayloadParse, parseWith } from './payload-parse';
import { type CallKind, type PendingCall, PendingCalls } from './pending-calls';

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

const INVOKE_CHANNELS: Readonly<Record<IpcInvokeChannel, IpcInvokeDefinition>> = ipcInvokeChannels;

const STREAM_CHANNELS: Readonly<Record<IpcStreamChannel, IpcStreamDefinition>> = ipcStreamChannels;

type AnyHandlers = IpcStreamHandlers<unknown>;

interface OpenStream {
  readonly channel: string;
  readonly parse: PayloadParse;
  readonly handlers: AnyHandlers;
}

type BridgeLog = (level: CoreLogLevel, line: string) => void;

type CallSpec = Omit<PendingCall, 'resolve'>;

const CARRIES_CALLER_INPUT: ReadonlySet<ToCore['type']> = new Set([
  'invoke',
  'mobile.invoke',
  'stream.start',
]);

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
  private readonly pending: PendingCalls;
  private readonly streams = new Map<string, OpenStream>();
  private nextId = 1;
  private halted = false;

  constructor(
    private readonly post: (message: ToCore) => void,
    private readonly log: BridgeLog,
  ) {
    this.pending = new PendingCalls((label, issues) => {
      this.warnMalformed(label, issues);
    });
  }

  invoke<C extends IpcInvokeChannel>(
    channel: C,
    ...args: IpcInvokeArgs<C>
  ): Promise<IpcResult<IpcInvokeOutput<C>>> {
    const call: CallSpec = {
      kind: 'invoke',
      label: channel,
      parse: parseWith(INVOKE_CHANNELS[channel].output),
    };
    return this.call(call, (id) => ({
      type: 'invoke',
      id,
      envelope: { channel, input: args[0] },
    })) as Promise<IpcResult<IpcInvokeOutput<C>>>;
  }

  request(request: MobileRequest): Promise<IpcResult<MobileResult>> {
    const call: CallSpec = {
      kind: 'mobile',
      label: request.kind,
      parse: parseWith(MOBILE_RESULT_SCHEMAS[request.kind]),
    };
    return this.call(call, (id) => ({ type: 'mobile.invoke', id, request })) as Promise<
      IpcResult<MobileResult>
    >;
  }

  subscribe<C extends IpcStreamChannel>(
    channel: C,
    handlers: IpcStreamHandlers<IpcStreamEvent<C>>,
    ...args: IpcStreamArgs<C>
  ): IpcUnsubscribe {
    const stream = {
      channel,
      parse: parseWith(STREAM_CHANNELS[channel].event),
      handlers: handlers as AnyHandlers,
    };
    return this.open(stream, args[0]);
  }

  settle(id: number, kind: CallKind, result: IpcResult<unknown>): void {
    this.pending.settle(id, kind, result);
  }

  refuse(id: number, error: ApiErrorBody): void {
    this.pending.refuse(id, error);
  }

  deliver(message: IpcStreamMessage): void {
    const stream = this.streams.get(message.streamId);
    if (stream === undefined) {
      return;
    }
    const { handlers } = stream;
    if (message.kind === 'event') {
      this.deliverEvent(stream, message.event);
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
    const stream = this.streams.get(streamId);
    if (stream === undefined) {
      return;
    }
    this.streams.delete(streamId);
    this.send({ type: 'stream.cancel', envelope: { streamId } });
    callSafely(() => {
      stream.handlers.onError?.(error);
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
    const streams = [...this.streams.values()];
    this.streams.clear();
    this.pending.failAll(error);
    streams.forEach(({ handlers }) => {
      callSafely(() => {
        handlers.onError?.(error);
      });
    });
  }

  private deliverEvent(stream: OpenStream, event: unknown): void {
    const parsing = stream.parse(event);
    if (!parsing.ok) {
      this.warnMalformed(stream.channel, parsing.issues);
      return;
    }
    callSafely(() => {
      stream.handlers.onEvent(parsing.value);
    });
  }

  private warnMalformed(label: string, issues: readonly string[]): void {
    try {
      this.log('warn', describeIssues(label, issues));
    } catch {
      return;
    }
  }

  private call(call: CallSpec, message: (id: number) => ToCore): Promise<IpcResult<unknown>> {
    if (this.halted) {
      return Promise.resolve(failure(CORE_NOT_RUNNING));
    }
    const id = this.nextId++;
    return new Promise((resolve) => {
      this.pending.add(id, { ...call, resolve });
      if (this.send(message(id))) {
        return;
      }
      this.pending.remove(id);
      resolve(failure(POST_FAILED));
    });
  }

  private open(stream: OpenStream, input: unknown): IpcUnsubscribe {
    if (this.halted) {
      return failLater(stream.handlers, CORE_NOT_RUNNING);
    }
    const streamId = `stream-${String(this.nextId++)}`;
    this.streams.set(streamId, stream);
    const { channel } = stream;
    if (!this.send({ type: 'stream.start', envelope: { streamId, channel, input } })) {
      this.streams.delete(streamId);
      return failLater(stream.handlers, POST_FAILED);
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
