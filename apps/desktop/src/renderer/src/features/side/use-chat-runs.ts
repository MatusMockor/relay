import { systemTimeZone } from '../calendar/calendar-time';
import { historyOf } from './chat-history';
import { addTurn, useConversation } from './chat-store';
import { type ChatTurn, isRunning, newTurn } from './chat-turn';
import { type Citation, quoteOf } from './citation/citation';
import type { ChatContext } from './use-chat-context';
import type { RunTurn } from './use-turn-runner';

export const CREATE_TASK_QUESTION = 'Vytvor úlohu z tohto vlákna';

export const useChatRuns = ({ key, threadId }: ChatContext, run: RunTurn) => {
  const { turns } = useConversation(key);
  const running = isRunning(turns);
  const start = (turn: ChatTurn): void => {
    addTurn(key, turn);
    run(turn);
  };
  const ask = (text: string, citations: readonly Citation[] = []): boolean => {
    const question = text.trim();
    if (question === '' || running) {
      return false;
    }
    const input = {
      kind: 'chatAnswer' as const,
      question,
      threadId,
      history: historyOf(turns),
      ...(citations.length === 0 ? {} : { quote: citations.map(quoteOf) }),
      timeZone: systemTimeZone(),
    };
    start(newTurn(question, input, citations));
    return true;
  };
  const createTask = (hint: string): boolean => {
    if (threadId === null || running) {
      return false;
    }
    const trimmed = hint.trim();
    const question = trimmed === '' ? CREATE_TASK_QUESTION : `${CREATE_TASK_QUESTION}: ${trimmed}`;
    start(
      newTurn(question, {
        kind: 'createTask',
        threadId,
        hint: trimmed === '' ? null : trimmed.slice(0, 2_000),
        timeZone: systemTimeZone(),
      }),
    );
    return true;
  };
  return { running, ask, createTask };
};
