import type { AgentSourceKind, AgentSourceSnapshot } from '@relay/shared/domain';
import type { AgentSource, AgentSourceReading } from './agent-source';
import { AgentSourceError } from './agent-source-error';

export interface AgentSourceCollectorOptions {
  readonly now?: () => Date;
  readonly timeoutMs?: number;
  readonly onUnexpected?: (source: AgentSourceKind, error: unknown) => void;
}

const DEFAULT_TIMEOUT_MS = 30_000;

const rejectWhenAborted = (signal: AbortSignal): Promise<never> =>
  new Promise((_resolve, reject) => {
    const refuse = () => {
      reject(new AgentSourceError('offline', 'Zdroj neodpovedal včas.'));
    };
    if (signal.aborted) {
      refuse();
      return;
    }
    signal.addEventListener('abort', refuse, { once: true });
  });

export class AgentSourceCollector {
  constructor(private readonly options: AgentSourceCollectorOptions = {}) {}

  collect(source: AgentSource, signal?: AbortSignal): Promise<AgentSourceSnapshot> {
    const timeout = AbortSignal.timeout(this.options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
    const deadline = signal === undefined ? timeout : AbortSignal.any([timeout, signal]);
    return Promise.race([
      Promise.resolve().then(() => source.read(deadline)),
      rejectWhenAborted(deadline),
    ]).then(
      (reading) => this.success(source.kind, reading),
      (error: unknown) => this.failure(source.kind, error),
    );
  }

  private success(source: AgentSourceKind, reading: AgentSourceReading): AgentSourceSnapshot {
    const { runs, detail, limited = false } = reading;
    return { source, status: 'ok', runs, detail, limited, checkedAt: this.checkedAt() };
  }

  private failure(source: AgentSourceKind, error: unknown): AgentSourceSnapshot {
    const failed = { source, runs: [], limited: false, checkedAt: this.checkedAt() };
    if (error instanceof AgentSourceError) {
      return { ...failed, status: error.status, detail: error.message };
    }
    this.options.onUnexpected?.(source, error);
    return { ...failed, status: 'offline', detail: 'Zdroj sa nepodarilo načítať.' };
  }

  private checkedAt(): string {
    return (this.options.now?.() ?? new Date()).toISOString();
  }
}
