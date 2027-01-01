import { ConflictError } from '@relay/engine';
import type { AgentWorkWrite } from '@relay/shared/domain';

const MAX_REMEMBERED = 500;
const OTHER_WORK_MESSAGE = 'Táto požiadavka už patrí inému textu. Odošli ho znova ako nový.';

interface Remembered<Value> {
  readonly fingerprint: string;
  readonly maybeWritten: boolean;
  readonly outcome: Promise<AgentWorkWrite<Value>> | null;
}

export interface KeyedWrite<Value> {
  readonly requestKey: string;
  readonly fingerprint: string;
  readonly write: () => Promise<AgentWorkWrite<Value>>;
}

export class WriteOutcomes<Value> {
  private readonly remembered = new Map<string, Remembered<Value>>();

  once({ requestKey, fingerprint, write }: KeyedWrite<Value>): Promise<AgentWorkWrite<Value>> {
    const known = this.remembered.get(requestKey);
    if (known !== undefined && known.fingerprint !== fingerprint) {
      return Promise.reject(new ConflictError(OTHER_WORK_MESSAGE));
    }
    if (known !== undefined && known.outcome !== null) {
      return known.outcome;
    }
    const maybeWritten = known?.maybeWritten ?? false;
    const outcome = write();
    this.remember(requestKey, { fingerprint, maybeWritten, outcome });
    void outcome.then(
      ({ status }) => {
        if (status === 'uncertain') {
          this.remember(requestKey, { fingerprint, maybeWritten: true, outcome: null });
        }
      },
      () => {
        this.forget(requestKey, { fingerprint, maybeWritten, outcome: null });
      },
    );
    return outcome;
  }

  private forget(requestKey: string, attempt: Remembered<Value>): void {
    if (attempt.maybeWritten) {
      this.remember(requestKey, attempt);
      return;
    }
    this.remembered.delete(requestKey);
  }

  private remember(requestKey: string, entry: Remembered<Value>): void {
    this.remembered.delete(requestKey);
    this.remembered.set(requestKey, entry);
    const [oldest] = this.remembered.keys();
    if (this.remembered.size > MAX_REMEMBERED && oldest !== undefined) {
      this.remembered.delete(oldest);
    }
  }
}
