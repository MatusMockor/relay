import { changedWork } from '@relay/agent-overview';
import { ConflictError } from '@relay/engine';
import type { AgentWorkWrite } from '@relay/shared/domain';

const MAX_REMEMBERED = 500;
const OTHER_WORK_MESSAGE = 'Táto požiadavka už patrí inému textu. Odošli ho znova ako nový.';
const OTHER_SOURCE_MESSAGE =
  'Táto požiadavka patrí predošlému nastaveniu zdroja, teraz sa nič neodoslalo. Skontroluj, či neodišla už predtým.';

interface Remembered<Value> {
  readonly identity: string;
  readonly fingerprint: string;
  readonly maybeWritten: boolean;
  readonly outcome: Promise<AgentWorkWrite<Value>> | null;
}

export interface KeyedWrite<Value> {
  readonly identity: string;
  readonly requestKey: string;
  readonly fingerprint: string;
  readonly write: () => Promise<AgentWorkWrite<Value>>;
}

export class WriteOutcomes<Value> {
  private readonly remembered = new Map<string, Remembered<Value>>();

  once({
    identity,
    requestKey,
    fingerprint,
    write,
  }: KeyedWrite<Value>): Promise<AgentWorkWrite<Value>> {
    const known = this.remembered.get(requestKey);
    if (known !== undefined && known.identity !== identity) {
      return Promise.reject(changedWork(OTHER_SOURCE_MESSAGE));
    }
    if (known !== undefined && known.fingerprint !== fingerprint) {
      return Promise.reject(new ConflictError(OTHER_WORK_MESSAGE));
    }
    if (known !== undefined && known.outcome !== null) {
      return known.outcome;
    }
    const maybeWritten = known?.maybeWritten ?? false;
    const attempt = { identity, fingerprint, maybeWritten, outcome: null };
    const outcome = write();
    this.remember(requestKey, { ...attempt, outcome });
    void outcome.then(
      ({ status }) => {
        if (status === 'uncertain') {
          this.remember(requestKey, { ...attempt, maybeWritten: true });
        }
      },
      () => {
        this.forget(requestKey, attempt);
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
