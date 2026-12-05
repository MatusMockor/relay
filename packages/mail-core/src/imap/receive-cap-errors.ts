import { ProviderError } from '@relay/engine';
import { isFields } from './object-fields';

export class ReceiveCapExceededError extends ProviderError {
  constructor(
    readonly literalSize: number,
    readonly maxSize: number,
    options?: ErrorOptions,
  ) {
    super(
      `IMAP response of ${literalSize} bytes exceeds the receive cap of ${maxSize} bytes`,
      options,
    );
  }
}

export class ReceiveCapUnavailableError extends Error {
  constructor() {
    super('IMAP client does not expose its response limits');
    this.name = new.target.name;
  }
}

const SIZE_FIELDS = new Map([
  ['LiteralTooLarge', 'literalSize'],
  ['ResponseTooLarge', 'responseSize'],
]);

export const capFailureOf = (error: unknown): ReceiveCapExceededError | null => {
  if (!isFields(error) || typeof error['code'] !== 'string') {
    return null;
  }
  const field = SIZE_FIELDS.get(error['code']);
  if (field === undefined) {
    return null;
  }
  const size = error[field];
  const max = error['maxSize'];
  if (typeof size !== 'number' || typeof max !== 'number') {
    return null;
  }
  return new ReceiveCapExceededError(size, max, { cause: error });
};

export const whenCapExceeded = <T>(read: Promise<T>, fallback: () => T): Promise<T> =>
  read.catch((error: unknown) => {
    if (error instanceof ReceiveCapExceededError) {
      return fallback();
    }
    throw error;
  });
