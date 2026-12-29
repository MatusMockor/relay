import { CHAT_QUOTE_LIMIT, type ThreadId } from '@relay/shared';
import { create } from 'zustand';
import type { ModelChoice } from '../ai/model-choice/model-choice';
import { type Citation, citationKey } from './citation/citation';
import { closeSideQuestion } from './citation/side-question-store';

export type TurnStatus = 'running' | 'done' | 'error';

export interface ChatTurn {
  readonly id: number;
  readonly question: string;
  readonly citations: readonly Citation[];
  readonly steps: readonly string[];
  readonly answer: string;
  readonly references: readonly ThreadId[];
  readonly status: TurnStatus;
  readonly foot: string;
}

interface ChatState {
  readonly turns: readonly ChatTurn[];
  readonly queued: string | null;
  readonly draft: string;
  readonly citations: readonly Citation[];
  readonly choice: ModelChoice | null;
  readonly ask: (question: string) => void;
}

export const useChat = create<ChatState>((set) => ({
  turns: [],
  queued: null,
  draft: '',
  citations: [],
  choice: null,
  ask: (question) => {
    set({ queued: question });
  },
}));

let sequence = 0;
const running = new Map<number, () => void>();

export const trackTurn = (id: number, stop: () => void): void => {
  running.set(id, stop);
};

export const resetChat = (): void => {
  running.forEach((stop) => {
    stop();
  });
  running.clear();
  closeSideQuestion();
  useChat.setState({ turns: [], queued: null, draft: '', citations: [], choice: null });
};

export const setChatChoice = (choice: ModelChoice): void => {
  useChat.setState({ choice });
};

export const setChatDraft = (draft: string): void => {
  useChat.setState({ draft });
};

export const addCitation = (citation: Citation): void => {
  useChat.setState(({ citations }) => {
    const known = citations.some((item) => citationKey(item) === citationKey(citation));
    return known || citations.length >= CHAT_QUOTE_LIMIT
      ? {}
      : { citations: [...citations, citation] };
  });
};

export const removeCitation = (citation: Citation): void => {
  useChat.setState(({ citations }) => ({
    citations: citations.filter((item) => citationKey(item) !== citationKey(citation)),
  }));
};

export const clearCitations = (): void => {
  useChat.setState({ citations: [] });
};

export const newTurn = (question: string, citations: readonly Citation[]): ChatTurn => {
  sequence += 1;
  return {
    id: sequence,
    question,
    citations,
    steps: [],
    answer: '',
    references: [],
    status: 'running',
    foot: '',
  };
};

export const startTurn = (question: string, citations: readonly Citation[] = []): number => {
  const turn = newTurn(question, citations);
  useChat.setState((state) => ({ queued: null, turns: [...state.turns, turn] }));
  return turn.id;
};

export const updateTurn = (id: number, patch: (turn: ChatTurn) => Partial<ChatTurn>): void => {
  if (!useChat.getState().turns.some((turn) => turn.id === id)) {
    return;
  }
  useChat.setState((state) => ({
    turns: state.turns.map((turn) => (turn.id === id ? { ...turn, ...patch(turn) } : turn)),
  }));
};
