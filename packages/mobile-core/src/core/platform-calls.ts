import { EngineError, type Logger } from '@relay/engine';
import type { TimerHandle, Timers } from '@relay/local-runtime';
import { safePost } from '../channel/safe-post';
import type { FromCore } from '../protocol/from-core';
import type { PlatformCall, PlatformResult } from '../protocol/platform-call';

export const PLATFORM_CALL_TIMEOUT_MS = 15_000;

export interface PlatformCallsOptions {
  readonly timers: Timers;
  readonly logger: Logger;
  readonly timeoutMs?: number;
}

export interface PlatformCallOptions {
  readonly timeoutMs?: number;
  readonly signal?: AbortSignal;
}

export class PlatformCallTimeoutError extends EngineError {
  constructor(type: PlatformCall['type']) {
    super('internal', `Platform call ${type} timed out`);
  }
}

export class PlatformCallAbortedError extends EngineError {
  constructor(type: PlatformCall['type']) {
    super('internal', `Platform call ${type} was aborted`);
  }
}

interface PendingCall {
  readonly resolve: (value: unknown) => void;
  readonly reject: (error: Error) => void;
  readonly deadline: TimerHandle;
  readonly detach: () => void;
}

const UNDELIVERABLE = 'Platform call could not be sent to the app';

export class PlatformCalls {
  private readonly pending = new Map<number, PendingCall>();
  private nextId = 1;
  private stopped: Error | null = null;

  constructor(
    private readonly post: (message: FromCore) => void,
    private readonly options: PlatformCallsOptions,
  ) {}

  call(call: PlatformCall, options: PlatformCallOptions = {}): Promise<unknown> {
    if (this.stopped !== null) {
      return Promise.reject(this.stopped);
    }
    const { signal } = options;
    if (signal?.aborted === true) {
      return Promise.reject(new PlatformCallAbortedError(call.type));
    }
    const id = this.nextId++;
    const timeoutMs = options.timeoutMs ?? this.options.timeoutMs ?? PLATFORM_CALL_TIMEOUT_MS;
    return new Promise((resolve, reject) => {
      const abort = () => {
        this.take(id)?.reject(new PlatformCallAbortedError(call.type));
      };
      const deadline = this.options.timers.after(timeoutMs, () => {
        this.expire(id, call, timeoutMs);
      });
      signal?.addEventListener('abort', abort, { once: true });
      const detach = () => {
        signal?.removeEventListener('abort', abort);
      };
      this.pending.set(id, { resolve, reject, deadline, detach });
      if (safePost(this.post, { type: 'platform.call', id, call })) {
        return;
      }
      this.take(id);
      reject(new EngineError('internal', UNDELIVERABLE));
    });
  }

  settle(id: number, result: PlatformResult): void {
    const pending = this.take(id);
    if (pending === undefined) {
      return;
    }
    if (result.ok) {
      pending.resolve(result.value);
      return;
    }
    pending.reject(new EngineError(result.error.code, result.error.message));
  }

  refuse(id: number, error: Error): void {
    this.take(id)?.reject(error);
  }

  stop(error: Error): void {
    this.stopped = error;
    [...this.pending.keys()].forEach((id) => {
      this.refuse(id, error);
    });
  }

  private expire(id: number, call: PlatformCall, timeoutMs: number): void {
    const pending = this.take(id);
    if (pending === undefined) {
      return;
    }
    pending.reject(new PlatformCallTimeoutError(call.type));
    try {
      this.options.logger.warn('A platform call timed out', { call: call.type, timeoutMs });
    } catch {
      return;
    }
  }

  private take(id: number): PendingCall | undefined {
    const pending = this.pending.get(id);
    this.pending.delete(id);
    pending?.deadline.cancel();
    pending?.detach();
    return pending;
  }
}
