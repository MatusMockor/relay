import { queryKeys, useClient } from '@relay/client/react';
import type { AiJobInput, AiRunRequest, ThreadId } from '@relay/shared';
import { useQueryClient } from '@tanstack/react-query';
import { effectiveEffort, effectiveModel, type ModelChoice } from '../ai/model-choice/model-choice';
import { type Citation, quoteOf } from './citation/citation';
import { startTurn, trackTurn, updateTurn, useChat } from './chat-store';
import { reduceTurn } from './chat-turn-reducer';
import { systemTimeZone } from '../calendar/calendar-time';

export interface ChatRunOptions {
  readonly override: ModelChoice | null;
  readonly runnerLabel: string;
  readonly threadId: ThreadId | null;
}

export const CREATE_TASK_QUESTION = 'Vytvor úlohu z tohto vlákna';

export const requestOf = (input: AiJobInput, override: ModelChoice | null): AiRunRequest =>
  override === null
    ? { input }
    : {
        input,
        runner: override.runner,
        model: effectiveModel(override),
        effort: effectiveEffort(override),
      };

export const useChatRuns = ({ override, runnerLabel, threadId }: ChatRunOptions) => {
  const client = useClient();
  const queryClient = useQueryClient();
  const { turns } = useChat();
  const running = turns.some((turn) => turn.status === 'running');
  const start = (question: string, input: AiJobInput, citations: readonly Citation[] = []) => {
    const id = startTurn(question, citations);
    const started = performance.now();
    const stop = client.runAi(requestOf(input, override), (event) => {
      updateTurn(id, reduceTurn(event, runnerLabel, started));
      if (event.type === 'completed' && event.output.kind === 'createTask') {
        void queryClient.invalidateQueries({ queryKey: queryKeys.taskLists() });
      }
    });
    trackTurn(id, stop);
  };
  const ask = (text: string, citations: readonly Citation[] = []): boolean => {
    const question = text.trim();
    if (question === '' || running) {
      return false;
    }
    const history = turns.flatMap((turn) =>
      turn.status === 'done'
        ? [
            { role: 'user' as const, text: turn.question },
            { role: 'assistant' as const, text: turn.answer },
          ]
        : [],
    );
    start(
      question,
      {
        kind: 'chatAnswer',
        question,
        threadId,
        history,
        ...(citations.length === 0 ? {} : { quote: citations.map(quoteOf) }),
        timeZone: systemTimeZone(),
      },
      citations,
    );
    return true;
  };
  const createTask = (hint: string): boolean => {
    if (threadId === null || running) {
      return false;
    }
    const trimmed = hint.trim();
    start(trimmed === '' ? CREATE_TASK_QUESTION : `${CREATE_TASK_QUESTION}: ${trimmed}`, {
      kind: 'createTask',
      threadId,
      hint: trimmed === '' ? null : trimmed.slice(0, 2_000),
      timeZone: systemTimeZone(),
    });
    return true;
  };
  return { running, ask, createTask };
};
