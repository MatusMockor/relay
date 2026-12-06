import { ProviderError } from '@relay/engine';
import type { FetchMessageObject, ImapFlow } from 'imapflow';
import type { ReceiveCapHandle } from './receive-cap';

export const RESPONSE_FLOOR_BYTES = 1024;

export class FetchBudgetExceededError extends ProviderError {
  constructor(
    readonly budgetBytes: number,
    options?: ErrorOptions,
  ) {
    super(`IMAP fetch returned more than its budget of ${budgetBytes} bytes`, options);
  }
}

export class FetchRowsExceededError extends FetchBudgetExceededError {
  constructor(
    readonly rows: number,
    readonly bytes: number,
    budgetBytes: number,
  ) {
    super(budgetBytes);
    this.message = `IMAP fetch returned ${String(rows)} rows, more than its budget allows`;
  }
}

export interface FetchBudget {
  readonly bytes: number;
  readonly rows: number;
}

const BUFFER_FIELDS = new Set(['source', 'headers', 'bodyParts']);

const partBytes = (parts: Map<string, Buffer> | undefined): number =>
  [...(parts?.values() ?? [])].reduce(
    (total, part) => total + (Buffer.isBuffer(part) ? part.length : 0),
    0,
  );

const serializable = (_key: string, value: unknown): unknown => {
  if (value instanceof Set) {
    return [...(value as Set<unknown>)];
  }
  return typeof value === 'bigint' ? value.toString() : value;
};

const metadataOf = (message: FetchMessageObject): Record<string, unknown> =>
  Object.fromEntries(Object.entries(message).filter(([key]) => !BUFFER_FIELDS.has(key)));

const metadataBytes = (message: FetchMessageObject): number =>
  Buffer.byteLength(JSON.stringify(metadataOf(message), serializable));

export const fetchedBytes = (message: FetchMessageObject): number =>
  (message.source?.length ?? 0) +
  (message.headers?.length ?? 0) +
  partBytes(message.bodyParts) +
  metadataBytes(message);

export const responseCost = (message: FetchMessageObject): number =>
  Math.max(RESPONSE_FLOOR_BYTES, fetchedBytes(message));

export class FetchMeter {
  private bytes = 0;
  private rows = 0;

  constructor(
    private readonly client: ImapFlow,
    private readonly budget: FetchBudget,
    private readonly cap: ReceiveCapHandle,
  ) {}

  charge(message: FetchMessageObject): void {
    this.bytes += responseCost(message);
    this.rows += 1;
    if (this.bytes > this.budget.bytes) {
      this.client.close();
      throw new FetchBudgetExceededError(this.budget.bytes);
    }
    if (this.rows > this.budget.rows) {
      this.client.close();
      throw new FetchRowsExceededError(this.rows, this.bytes, this.budget.bytes);
    }
    this.cap.narrow(this.budget.bytes - this.bytes);
  }
}
