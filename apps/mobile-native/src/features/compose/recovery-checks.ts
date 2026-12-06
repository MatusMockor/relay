import { ChangeListeners } from './change-listeners';

export type CheckStatus = 'not_found' | 'unknown' | 'confirmed';

export const SENT_LOOKUP_TIMEOUT_MS = 30_000;

export interface CheckAnswer {
  readonly messageIdHeader: string;
  readonly status: CheckStatus;
}

export type CheckAnswers = ReadonlyMap<string, CheckAnswer>;

export const statusIn = (
  answers: CheckAnswers,
  id: string,
  messageIdHeader: string,
): CheckStatus | null => {
  const answer = answers.get(id);
  return answer?.messageIdHeader === messageIdHeader ? answer.status : null;
};

export class RecoveryChecks {
  private answers: CheckAnswers = new Map();
  private readonly checking = new Map<string, string>();
  private readonly listeners = new ChangeListeners();

  constructor(readonly lookupTimeoutMs = SENT_LOOKUP_TIMEOUT_MS) {}

  readonly snapshot = (): CheckAnswers => this.answers;

  readonly subscribe = (listener: () => void): (() => void) => this.listeners.add(listener);

  begin(id: string, messageIdHeader: string): boolean {
    if (this.checking.get(id) === messageIdHeader) {
      return false;
    }
    this.checking.set(id, messageIdHeader);
    return true;
  }

  finish(id: string, messageIdHeader: string, status: CheckStatus | null): void {
    if (this.checking.get(id) !== messageIdHeader) {
      return;
    }
    this.checking.delete(id);
    if (statusIn(this.answers, id, messageIdHeader) === 'confirmed') {
      return;
    }
    this.answer(id, status === null ? null : { messageIdHeader, status });
  }

  drop(id: string): void {
    this.checking.delete(id);
    this.answer(id, null);
  }

  confirm(id: string, messageIdHeader: string): void {
    this.answer(id, { messageIdHeader, status: 'confirmed' });
  }

  forget(id: string, messageIdHeader: string): void {
    if (this.answers.get(id)?.messageIdHeader !== messageIdHeader) {
      return;
    }
    this.answer(id, null);
  }

  private answer(id: string, answer: CheckAnswer | null): void {
    const next = new Map(this.answers);
    next.delete(id);
    if (answer !== null) {
      next.set(id, answer);
    }
    this.answers = next;
    this.listeners.notify();
  }
}
