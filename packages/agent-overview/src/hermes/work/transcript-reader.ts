import type { HermesWorkRef } from '@relay/shared/domain';
import { RetryQueue } from '../retry-queue';
import { storedEndingOf } from '../stored-ending';
import { lacksTurn, type TurnEnding } from '../turn-ending';
import type { CommandFailures } from './command-failures';
import type { StoredTurns } from './hermes-stored-messages';
import { readTranscript } from './hermes-transcript';
import type { HermesTranscript } from './hermes-work-schemas';
import type { HermesCaller } from './hermes-work-socket';

const TIMEOUT_MS = 5_000;

export interface TranscriptSources {
  readonly commands: CommandFailures;
  readonly turns: StoredTurns;
  readonly now: () => Date;
}

export interface LatestTranscript {
  readonly page: HermesTranscript;
  readonly ending: TurnEnding | null;
}

export class TranscriptReader {
  private readonly retries = new RetryQueue();
  private readonly asked: { sessionId: string; mark: string; activity: number };
  private isMissing = false;

  constructor(
    private readonly ref: HermesWorkRef,
    private readonly sources: TranscriptSources,
    private readonly signal: AbortSignal,
  ) {
    this.asked = { sessionId: ref.sessionId, mark: '', activity: 0 };
  }

  async latest(caller: HermesCaller): Promise<LatestTranscript> {
    const { commands } = this.sources;
    const page = await commands.mark(this.ref, await readTranscript(caller, this.ref), this.signal);
    this.isMissing = lacksTurn(page.rows, page.next_cursor === null);
    return { page, ending: await this.missingEnding() };
  }

  async missingEnding(): Promise<TurnEnding | null> {
    const { turns, now } = this.sources;
    if (!this.isMissing || this.retries.due([this.asked], now()).length === 0) {
      return null;
    }
    const limit = AbortSignal.any([this.signal, AbortSignal.timeout(TIMEOUT_MS)]);
    const ending = await storedEndingOf(turns, this.ref, limit);
    if (ending === null) {
      this.retries.fail(this.asked, now());
      return null;
    }
    this.isMissing = false;
    this.retries.succeed(this.asked.sessionId);
    return ending;
  }
}
