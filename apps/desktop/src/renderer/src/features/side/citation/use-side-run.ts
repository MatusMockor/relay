import { systemTimeZone } from '../../calendar/calendar-time';
import type { SideThread } from '../ai-conversation';
import { historyOf } from '../chat-history';
import { addAsideTurn, useConversation } from '../chat-store';
import { isRunning, newTurn } from '../chat-turn';
import type { ChatContext } from '../use-chat-context';
import type { RunTurn } from '../use-turn-runner';
import { quoteOf } from './citation';

export const useSideRun = (
  { key, threadId }: ChatContext,
  { citation, draft, turns }: SideThread,
  run: RunTurn,
) => {
  const conversation = useConversation(key);
  const source = conversation.turns.find((turn) => turn.id === citation.turnId);
  const running = isRunning(turns);
  const ask = (): void => {
    const question = draft.trim();
    if (question === '' || running || source === undefined) {
      return;
    }
    const turn = newTurn(question, {
      kind: 'chatAnswer',
      question,
      threadId,
      history: historyOf([source, ...turns]),
      quote: [quoteOf(citation)],
      timeZone: systemTimeZone(),
    });
    addAsideTurn(key, turn);
    run(turn);
  };
  return { running, ask };
};
