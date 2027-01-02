import type { AgentWorkDetail } from '@relay/shared/domain';
import {
  IDLE,
  INTERRUPTED,
  lacksTurn,
  type TurnEnding,
  turnEndingOf,
  UNVERIFIED,
} from '../turn-ending';
import type { LiveTurn } from './live-turn';
import type { TranscriptWindow } from './transcript-window';

export interface OutcomeFacts {
  readonly needsMe: boolean;
  readonly working: boolean;
  readonly hasError: boolean;
  readonly turn: Pick<LiveTurn, 'outcome' | 'isEmpty'>;
  readonly window: Pick<TranscriptWindow, 'rows' | 'hasEarlier' | 'olderEnding'>;
}

const storedEnding = ({ rows, hasEarlier, olderEnding }: OutcomeFacts['window']): TurnEnding =>
  lacksTurn(rows, !hasEarlier) ? (olderEnding ?? UNVERIFIED) : turnEndingOf(rows, !hasEarlier);

const endingOf = ({ hasError, turn, window }: OutcomeFacts): TurnEnding => {
  if (hasError || turn.outcome === 'error') {
    return { state: 'failed', reason: null };
  }
  if (turn.outcome === 'interrupted') {
    return INTERRUPTED;
  }
  return turn.outcome === 'complete' && !turn.isEmpty ? IDLE : storedEnding(window);
};

export const outcomeOf = (facts: OutcomeFacts): Pick<AgentWorkDetail, 'state' | 'ending'> => {
  if (facts.needsMe) {
    return { state: 'needsMe', ending: null };
  }
  if (facts.working) {
    return { state: 'working', ending: null };
  }
  const ending = endingOf(facts);
  return ending.state === 'failed'
    ? { state: 'failed', ending: null }
    : { state: 'done', ending: ending.ending };
};
