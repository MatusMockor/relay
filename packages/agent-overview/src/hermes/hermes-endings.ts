import type { HermesWorkRef } from '@relay/shared/domain';
import { AgentSourceError, isSignInRequired } from '../core/agent-source-error';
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

interface Verdict {
  readonly mark: string;
  readonly ending: TurnEnding;
}

export class HermesEndings {
  private readonly verdicts = new Map<string, Map<string, Verdict>>();

  constructor(
    private readonly turns: StoredTurns,
    private readonly budgetMs = BUDGET_MS,
  ) {}

  async read(
    profile: string,
    finished: readonly FinishedConversation[],
    signal: AbortSignal,
  ): Promise<ReadonlyMap<string, TurnEnding>> {
    const before = this.verdicts.get(profile);
    const known = new Map(
      finished.flatMap(({ sessionId, mark }) => {
        const verdict = before?.get(sessionId);
        return verdict?.mark === mark ? [[sessionId, verdict] as const] : [];
      }),
    );
    this.verdicts.set(profile, known);
    const unread = finished
      .filter(({ sessionId }) => !known.has(sessionId))
      .sort((left, right) => right.activity - left.activity);
    await this.learn(profile, unread, known, signal);
    return new Map([...known].map(([sessionId, { ending }]) => [sessionId, ending]));
  }

  keepOnly(profiles: ReadonlySet<string>): void {
    [...this.verdicts.keys()]
      .filter((profile) => !profiles.has(profile))
      .forEach((profile) => {
        this.verdicts.delete(profile);
      });
  }

  private async learn(
    profile: string,
    unread: readonly FinishedConversation[],
    known: Map<string, Verdict>,
    signal: AbortSignal,
  ): Promise<void> {
    const pass = new AbortController();
    const limit = AbortSignal.any([signal, pass.signal, AbortSignal.timeout(this.budgetMs)]);
    const queue = [...unread];
    let failures = 0;
    const work = async (): Promise<void> => {
      for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
        if (limit.aborted) {
          return;
        }
        const { sessionId, mark } = next;
        const ending = await this.endingOf({ source: 'hermes', profile, sessionId }, limit);
        if (ending !== null) {
          known.set(sessionId, { mark, ending });
          continue;
        }
        failures += 1;
        if (failures >= MAX_FAILURES) {
          pass.abort();
        }
      }
    };
    try {
      await Promise.all(Array.from({ length: Math.min(MAX_PARALLEL, queue.length) }, work));
    } finally {
      pass.abort();
    }
  }

  private endingOf(ref: HermesWorkRef, signal: AbortSignal): Promise<TurnEnding | null> {
    return this.turns.latest(ref, signal).then(
      (rows) => (rows === null ? UNVERIFIED : turnEndingOf(rows)),
      (error: unknown) => {
        if (error instanceof AgentSourceError && !isSignInRequired(error)) {
          return null;
        }
        throw error;
      },
    );
  }
}
