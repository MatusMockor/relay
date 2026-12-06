import type { RetryOutcome } from './retry-outcomes';
import { RETRY_CALENDAR_PASS_BYTES } from './retry-schedule';

const codePointBytes = (code: number): number => {
  if (code < 0x80) {
    return 1;
  }
  if (code < 0x800) {
    return 2;
  }
  return code < 0x10000 ? 3 : 4;
};

const utf8Bytes = (text: string): number => {
  let bytes = 0;
  for (const character of text) {
    bytes += codePointBytes(character.codePointAt(0) ?? 0);
  }
  return bytes;
};

const outcomeBytes = (outcome: RetryOutcome): number =>
  outcome.kind === 'claim' ? outcome.parts.reduce((total, part) => total + utf8Bytes(part), 0) : 0;

export class CalendarRetryBudget {
  private used = 0;

  full(): boolean {
    return this.used >= RETRY_CALENDAR_PASS_BYTES;
  }

  take(outcome: RetryOutcome): boolean {
    const bytes = outcomeBytes(outcome);
    if (this.used > 0 && this.used + bytes > RETRY_CALENDAR_PASS_BYTES) {
      return false;
    }
    this.used += bytes;
    return true;
  }
}
