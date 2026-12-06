import { errorCopyOf } from '@relay/client/mobile';

export const describeActionFailure =
  (log: (line: string) => void, what: string) =>
  (error: unknown): string => {
    log(`${what} failed: ${String(error)}`);
    return errorCopyOf(error);
  };
