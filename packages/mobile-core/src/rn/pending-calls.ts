import type { ApiErrorBody } from '@relay/shared/api';
import type { IpcResult } from '@relay/shared/ipc';
import type { PayloadParse } from './payload-parse';

export type CallKind = 'invoke' | 'mobile';

export const MALFORMED_REPLY: ApiErrorBody = {
  code: 'internal',
  message: 'Malformed core reply',
};

type Settle = (result: IpcResult<unknown>) => void;

export type MalformedPayload = (label: string, issues: readonly string[]) => void;

export interface PendingCall {
  readonly kind: CallKind;
  readonly label: string;
  readonly parse: PayloadParse;
  readonly resolve: Settle;
}

const failure = (error: ApiErrorBody): IpcResult<never> => ({ ok: false, error });

const inFlight = (error: ApiErrorBody): ApiErrorBody => ({ ...error, delivery: 'uncertain' });

export class PendingCalls {
  private readonly calls = new Map<number, PendingCall>();

  constructor(private readonly malformed: MalformedPayload) {}

  add(id: number, call: PendingCall): void {
    this.calls.set(id, call);
  }

  remove(id: number): void {
    this.calls.delete(id);
  }

  settle(id: number, kind: CallKind, result: IpcResult<unknown>): void {
    const call = this.take(id);
    if (call === undefined) {
      return;
    }
    call.resolve(
      call.kind === kind ? this.checked(call, result) : failure(inFlight(MALFORMED_REPLY)),
    );
  }

  refuse(id: number, error: ApiErrorBody): void {
    this.take(id)?.resolve(failure(inFlight(error)));
  }

  failAll(error: ApiErrorBody): void {
    const calls = [...this.calls.values()];
    this.calls.clear();
    calls.forEach((call) => {
      call.resolve(failure(inFlight(error)));
    });
  }

  private checked(call: PendingCall, result: IpcResult<unknown>): IpcResult<unknown> {
    if (!result.ok) {
      return result;
    }
    const parsing = call.parse(result.data);
    if (parsing.ok) {
      return { ok: true, data: parsing.value };
    }
    this.malformed(call.label, parsing.issues);
    return failure(inFlight(MALFORMED_REPLY));
  }

  private take(id: number): PendingCall | undefined {
    const call = this.calls.get(id);
    this.calls.delete(id);
    return call;
  }
}
