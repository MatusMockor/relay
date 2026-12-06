import type { FetchMessageObject, ImapFlow } from 'imapflow';
import { fetchedBytes } from './fetch-meter';
import { ReceiveCapExceededError } from './receive-cap-errors';

export const STRAY_ROW_LIMIT = 1_000;
export const STRAY_BYTE_LIMIT = 1_048_576;

export interface StrayAllowance {
  readonly rows: number;
  readonly bytes: number;
}

export const MOBILE_STRAY_ALLOWANCE: StrayAllowance = {
  rows: STRAY_ROW_LIMIT,
  bytes: STRAY_BYTE_LIMIT,
};

export class StrayMeter {
  private bytes = 0;
  private rows = 0;

  constructor(
    private readonly client: ImapFlow,
    private readonly allowance: StrayAllowance,
  ) {}

  charge(message: FetchMessageObject): void {
    this.bytes += fetchedBytes(message);
    this.rows += 1;
    if (this.bytes <= this.allowance.bytes && this.rows <= this.allowance.rows) {
      return;
    }
    this.client.close();
    const cause = new Error(`IMAP sent ${String(this.rows)} rows for other UIDs`);
    throw new ReceiveCapExceededError(this.bytes, this.allowance.bytes, { cause });
  }
}
