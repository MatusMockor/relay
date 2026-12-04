import type { ApiErrorBody } from '@relay/shared/api';
import type { IpcResult } from '@relay/shared/ipc';

export type CallKind = 'invoke' | 'mobile';

export const MALFORMED_REPLY: ApiErrorBody = {
  code: 'internal',
  message: 'Malformed core reply',
};

type Settle = (result: IpcResult<unknown>) => void;

interface PendingCall {
  readonly kind: CallKind;
  readonly resolve: Settle;
}

const failure = (error: ApiErrorBody): IpcResult<never> => ({ ok: false, error });

export class PendingCalls {
  private readonly calls = new Map<number, PendingCall>();

  add(id: number, kind: CallKind, resolve: Settle): void {
    this.calls.set(id, { kind, resolve });
  }

  remove(id: number): void {
    this.calls.delete(id);
  }

  settle(id: number, kind: CallKind, result: IpcResult<unknown>): void {
    const call = this.take(id);
    if (call === undefined) {
      return;
    }
    call.resolve(call.kind === kind ? result : failure(MALFORMED_REPLY));
  }

  refuse(id: number, error: ApiErrorBody): void {
    this.take(id)?.resolve(failure(error));
  }

  failAll(error: ApiErrorBody): void {
    const calls = [...this.calls.values()];
    this.calls.clear();
    calls.forEach((call) => {
      call.resolve(failure(error));
    });
  }

  private take(id: number): PendingCall | undefined {
    const call = this.calls.get(id);
    this.calls.delete(id);
    return call;
  }
}
