import type { HermesWorkRef } from '@relay/shared/domain';
import { AgentSourceError, isSignInRequired } from '../core/agent-source-error';
import { RetryQueue } from './retry-queue';
import { type TurnEnding, turnEndingOf, UNVERIFIED } from './turn-ending';
import type { StoredTurns } from './work/hermes-stored-messages';

const MAX_PARALLEL = 4;
const MAX_FAILURES = 3;
const BUDGET_MS = 5_000;

export interface FinishedConversation {
  readonly sessionId: string;
  readonly mark: string;
  readonly activity: number;
}

export interface EndingsRead {
  readonly signal: AbortSignal;
  readonly now: Date;
}

interface Verdict {
  readonly mark: string;
  readonly ending: TurnEnding;
}

interface ProfileEndings {
  readonly verdicts: Map<string, Verdict>;
  readonly retries: RetryQueue;
}

interface Pass {
  readonly profile: string;
  readonly endings: ProfileEndings;
  readonly queue: FinishedConversation[];
  readonly stop: AbortController;
  readonly signal: AbortSignal;
  readonly now: Date;
  failures: number;
}

export class HermesEndings {
  private readonly profiles = new Map<string, ProfileEndings>();

  constructor(
    private readonly turns: StoredTurns,
    private readonly budgetMs = BUDGET_MS,
  ) {}

  async read(
    profile: string,
    finished: readonly FinishedConversation[],
    input: EndingsRead,
  ): Promise<ReadonlyMap<string, TurnEnding>> {
    const endings = this.current(profile, finished);
    const unread = finished.filter(({ sessionId }) => !endings.verdicts.has(sessionId));
    const queue = endings.retries.due(unread, input.now);
    await this.learn(profile, endings, queue, input);
    return new Map([...endings.verdicts].map(([sessionId, { ending }]) => [sessionId, ending]));
  }

  keepOnly(profiles: ReadonlySet<string>): void {
    [...this.profiles.keys()]
      .filter((profile) => !profiles.has(profile))
      .forEach((profile) => {
        this.profiles.delete(profile);
      });
  }

  private current(profile: string, finished: readonly FinishedConversation[]): ProfileEndings {
    const before = this.profiles.get(profile);
    const marks = new Map(finished.map(({ sessionId, mark }) => [sessionId, mark]));
    const verdicts = new Map(
      [...(before?.verdicts ?? [])].filter(([id, { mark }]) => marks.get(id) === mark),
    );
    const retries = before?.retries ?? new RetryQueue();
    retries.keepOnly(marks);
    const endings = { verdicts, retries };
    this.profiles.set(profile, endings);
    return endings;
  }

  private async learn(
    profile: string,
    endings: ProfileEndings,
    queue: FinishedConversation[],
    { signal, now }: EndingsRead,
  ): Promise<void> {
    const stop = new AbortController();
    const limit = AbortSignal.any([signal, stop.signal, AbortSignal.timeout(this.budgetMs)]);
    const pass: Pass = { profile, endings, queue, stop, signal: limit, now, failures: 0 };
    const workers = Array.from({ length: Math.min(MAX_PARALLEL, queue.length) }, () =>
      this.work(pass, signal),
    );
    try {
      await Promise.all(workers);
    } finally {
      stop.abort();
    }
  }

  private async work(pass: Pass, caller: AbortSignal): Promise<void> {
    const { profile, endings, queue, stop, signal, now } = pass;
    for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
      if (signal.aborted) {
        return;
      }
      const { sessionId, mark } = next;
      const ending = await this.endingOf({ source: 'hermes', profile, sessionId }, signal);
      if (ending !== null) {
        endings.verdicts.set(sessionId, { mark, ending });
        endings.retries.succeed(sessionId);
        continue;
      }
      if (stop.signal.aborted || caller.aborted) {
        return;
      }
      endings.retries.fail(next, now);
      pass.failures += 1;
      if (pass.failures >= MAX_FAILURES) {
        stop.abort();
      }
    }
  }

  private endingOf(ref: HermesWorkRef, signal: AbortSignal): Promise<TurnEnding | null> {
    return this.turns.latest(ref, signal).then(
      (tail) => (tail === null ? UNVERIFIED : turnEndingOf(tail.rows, tail.isWhole)),
      (error: unknown) => {
        if (error instanceof AgentSourceError && !isSignInRequired(error)) {
          return null;
        }
        throw error;
      },
    );
  }
}
