import { ProviderReadInterruptedError } from '@relay/engine';

export class ProtocolBudgetExceededError extends ProviderReadInterruptedError {
  constructor(
    readonly rows: number,
    readonly bytes: number,
    options?: ErrorOptions,
  ) {
    super(
      `IMAP sent ${String(rows)} rows of ${String(bytes)} bytes that do not answer the request`,
      options,
    );
  }
}
