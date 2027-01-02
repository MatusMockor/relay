import type { AgentWorkDetail } from '@relay/shared/domain';
import { type TurnEnding, type TurnRow, turnEndingOf, IDLE, INTERRUPTED } from '../turn-ending';
import type { LiveTurn } from './live-turn';

export interface OutcomeFacts {
  readonly needsMe: boolean;
  readonly working: boolean;
  readonly hasError: boolean;
  readonly turn: Pick<LiveTurn, 'outcome' | 'isEmpty'>;
  readonly rows: readonly TurnRow[];
  readonly hasEarlier: boolean;
}

const endingOf = ({ hasError, turn, rows, hasEarlier }: OutcomeFacts): TurnEnding => {
  if (hasError || turn.outcome === 'error') {
    return { state: 'failed', reason: null };
  }
  if (turn.outcome === 'interrupted') {
    return INTERRUPTED;
  }
  return turn.outcome === 'complete' && !turn.isEmpty ? IDLE : turnEndingOf(rows, !hasEarlier);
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
