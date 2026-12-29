import { queryKeys, useClient } from '@relay/client/react';
import type { AiJobInput, AiModelCatalogEntries, AiRunRequest } from '@relay/shared';
import { useQueryClient } from '@tanstack/react-query';
import { effectiveEffort, type ModelChoice } from '../ai/model-choice/model-choice';
import { closeRun, openRun } from './chat-runs';
import { restartTurn, updateTurn } from './chat-store';
import type { ChatTurn } from './chat-turn';
import { reduceTurn } from './chat-turn-reducer';

export interface TurnRunnerOptions {
  readonly catalog: AiModelCatalogEntries;
  readonly override: ModelChoice | null;
  readonly runnerLabel: string;
}

export type RunTurn = (turn: ChatTurn) => void;

export interface TurnRunner {
  readonly run: RunTurn;
  readonly retry: RunTurn;
}

const requestOf = (
  input: AiJobInput,
  catalog: AiModelCatalogEntries,
  override: ModelChoice | null,
): AiRunRequest =>
  override === null
    ? { input }
    : {
        input,
        runner: override.runner,
        model: override.model,
        effort: effectiveEffort(catalog, override),
      };

export const useTurnRunner = ({
  catalog,
  override,
  runnerLabel,
}: TurnRunnerOptions): TurnRunner => {
  const client = useClient();
  const queryClient = useQueryClient();
  const run: RunTurn = ({ id, input }) => {
    const started = performance.now();
    const attempt = openRun(id);
    attempt.stop = client.runAi(requestOf(input, catalog, override), (event) => {
      if (!attempt.live) {
        return;
      }
      updateTurn(id, reduceTurn(event, runnerLabel, started));
      if (event.type !== 'completed' && event.type !== 'failed') {
        return;
      }
      closeRun(id);
      if (event.type === 'completed' && event.output.kind === 'createTask') {
        void queryClient.invalidateQueries({ queryKey: queryKeys.taskLists() });
      }
    });
  };
  const retry: RunTurn = (turn) => {
    restartTurn(turn.id);
    run(turn);
  };
  return { run, retry };
};
