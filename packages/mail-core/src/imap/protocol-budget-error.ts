import { ProviderReadInterruptedError } from '@relay/engine';

export class ProtocolBudgetExceededError extends ProviderReadInterruptedError {
  constructor(
    readonly rows: number,
    readonly bytes: number,
  ) {
    super(
      `IMAP sent ${String(rows)} rows of ${String(bytes)} bytes that do not answer the request`,
    );
  }
}
