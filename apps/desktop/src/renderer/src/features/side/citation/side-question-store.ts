import { create } from 'zustand';
import type { ChatTurn } from '../chat-store';
import type { Citation } from './citation';

interface SideQuestionState {
  readonly citation: Citation | null;
  readonly draft: string;
  readonly turn: ChatTurn | null;
}

export const SIDE_QUESTION_INPUT = 'chat-aside-q';

const CLOSED: SideQuestionState = { citation: null, draft: '', turn: null };

export const useSideQuestion = create<SideQuestionState>(() => CLOSED);

const run: { stop: (() => void) | null } = { stop: null };

const stopRun = (): void => {
  run.stop?.();
  run.stop = null;
};

export const openSideQuestion = (citation: Citation): void => {
  stopRun();
  useSideQuestion.setState({ ...CLOSED, citation });
};

export const closeSideQuestion = (): void => {
  stopRun();
  useSideQuestion.setState(CLOSED);
};

export const setSideDraft = (draft: string): void => {
  useSideQuestion.setState({ draft });
};

export const startSideTurn = (turn: ChatTurn): void => {
  stopRun();
  useSideQuestion.setState({ turn, draft: '' });
};

export const trackSideRun = (stop: () => void): void => {
  run.stop = stop;
};

export const updateSideTurn = (id: number, patch: (turn: ChatTurn) => Partial<ChatTurn>): void => {
  useSideQuestion.setState(({ turn }) =>
    turn?.id === id ? { turn: { ...turn, ...patch(turn) } } : {},
  );
};
