import type { HermesWorkRef } from '@relay/shared/domain';
import { AgentSourceError, isSignInRequired } from '../core/agent-source-error';
import { type TurnEnding, turnEndingOf, UNVERIFIED } from './turn-ending';
import type { StoredTurns } from './work/hermes-stored-messages';

export const storedEndingOf = (
  turns: StoredTurns,
  ref: HermesWorkRef,
  signal: AbortSignal,
): Promise<TurnEnding | null> =>
  turns.latest(ref, signal).then(
    (tail) => (tail === null ? UNVERIFIED : turnEndingOf(tail.rows, tail.isWhole)),
    (error: unknown) => {
      if (error instanceof AgentSourceError && !isSignInRequired(error)) {
        return null;
      }
      throw error;
    },
  );
