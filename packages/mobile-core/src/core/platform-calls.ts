import { EngineError } from '@relay/engine';
import { safePost } from '../channel/safe-post';
import type { FromCore } from '../protocol/from-core';
import type { PlatformCall, PlatformResult } from '../protocol/platform-call';

interface PendingCall {
  readonly resolve: (value: unknown) => void;
  readonly reject: (error: Error) => void;
}

const UNDELIVERABLE = 'Platform call could not be sent to the app';

export class PlatformCalls {
  private readonly pending = new Map<number, PendingCall>();
  private nextId = 1;
  private stopped: Error | null = null;

  constructor(private readonly post: (message: FromCore) => void) {}

  call(call: PlatformCall): Promise<unknown> {
    if (this.stopped !== null) {
      return Promise.reject(this.stopped);
    }
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      if (safePost(this.post, { type: 'platform.call', id, call })) {
        return;
      }
      this.pending.delete(id);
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
    const pending = [...this.pending.values()];
    this.pending.clear();
    pending.forEach((call) => {
      call.reject(error);
    });
  }

  private take(id: number): PendingCall | undefined {
    const pending = this.pending.get(id);
    this.pending.delete(id);
    return pending;
  }
}
