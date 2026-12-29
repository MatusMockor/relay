import { useClient } from '@relay/client/react';
import { systemTimeZone } from '../../calendar/calendar-time';
import { newTurn, useChat } from '../chat-store';
import { reduceTurn } from '../chat-turn-reducer';
import { type ChatRunOptions, requestOf } from '../use-chat-runs';
import { quoteOf } from './citation';
import {
  startSideTurn,
  trackSideRun,
  updateSideTurn,
  useSideQuestion,
} from './side-question-store';

export const useSideRun = ({ override, runnerLabel, threadId }: ChatRunOptions) => {
  const client = useClient();
  const { citation, draft, turn } = useSideQuestion();
  const source = useChat((state) => state.turns.find((item) => item.id === citation?.turnId));
  const running = turn?.status === 'running';
  const ask = (): void => {
    const question = draft.trim();
    if (question === '' || running || citation === null || source === undefined) {
      return;
    }
    const next = newTurn(question, [citation]);
    const started = performance.now();
    startSideTurn(next);
    trackSideRun(
      client.runAi(
        requestOf(
          {
            kind: 'chatAnswer',
            question,
            threadId,
            history: [
              { role: 'user', text: source.question },
              { role: 'assistant', text: source.answer },
            ],
            quote: [quoteOf(citation)],
            timeZone: systemTimeZone(),
          },
          override,
        ),
        (event) => {
          updateSideTurn(next.id, reduceTurn(event, runnerLabel, started));
        },
      ),
    );
  };
  return { citation, draft, turn, running, ask };
};
