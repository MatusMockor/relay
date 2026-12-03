import type { AiRunnerRegistry } from '@relay/engine';
import type { AiLocationGate } from '@relay/local-runtime';
import type { IpcInvokeHandlers, IpcStreamHandlers } from '@relay/local-runtime/ipc';
import type { AiEvent } from '@relay/shared/domain';
import type { LocalAiRuns } from '../ai/local-ai-runs';

export interface AiHandlerDeps {
  readonly registry: AiRunnerRegistry;
  readonly gate: AiLocationGate;
  readonly runs: LocalAiRuns | null;
}

export const createAiInvokeHandlers = (deps: AiHandlerDeps): IpcInvokeHandlers => ({
  'ai.detectRunners': () => deps.registry.detectAll(),
});

async function* gatedRun(
  deps: AiHandlerDeps,
  runs: LocalAiRuns,
  request: Parameters<LocalAiRuns['stream']>[0],
): AsyncGenerator<AiEvent> {
  await deps.gate.assertLocal();
  yield* runs.stream(request);
}

export const createAiStreamHandlers = (deps: AiHandlerDeps): IpcStreamHandlers => {
  const { runs } = deps;
  if (runs === null) {
    return {};
  }
  return {
    'ai.run': (request, signal) => gatedRun(deps, runs, { ...request, signal }),
  };
};
