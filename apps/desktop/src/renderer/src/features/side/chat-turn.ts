import type { AiJobInput, ThreadId } from '@relay/shared';
import type { Citation } from './citation/citation';

export type TurnStatus = 'running' | 'done' | 'error' | 'cancelled';

export type TurnInput = Extract<AiJobInput, { kind: 'chatAnswer' | 'createTask' }>;

interface TurnProgress {
  readonly steps: readonly string[];
  readonly answer: string;
  readonly references: readonly ThreadId[];
  readonly status: TurnStatus;
  readonly foot: string;
}

export interface ChatTurn extends TurnProgress {
  readonly id: number;
  readonly question: string;
  readonly citations: readonly Citation[];
  readonly input: TurnInput;
}

export const FRESH_PROGRESS: TurnProgress = {
  steps: [],
  answer: '',
  references: [],
  status: 'running',
  foot: '',
};

let sequence = 0;

export const newTurn = (
  question: string,
  input: TurnInput,
  citations: readonly Citation[] = [],
): ChatTurn => {
  sequence += 1;
  return { ...FRESH_PROGRESS, id: sequence, question, input, citations };
};

export const isRunning = (turns: readonly ChatTurn[]): boolean =>
  turns.some((turn) => turn.status === 'running');
