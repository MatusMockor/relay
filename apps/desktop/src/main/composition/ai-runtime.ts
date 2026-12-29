import { CliDetector, createCliModelCatalog, createCliRunnerRegistry } from '@relay/ai';
import type { AiModelCatalog, AiRunnerRegistry } from '@relay/engine';
import { JsonAiModelCatalogRepository } from '../ai/json-ai-model-catalog-repository';
import type { LocalRuntimeInput } from './local-runtime-input';

export interface AiRuntime {
  readonly runners: AiRunnerRegistry;
  readonly models: AiModelCatalog;
}

export const createAiRuntime = (input: LocalRuntimeInput): AiRuntime => {
  const detector = input.aiDetector ?? new CliDetector();
  const models = createCliModelCatalog({
    detector,
    clock: input.clock,
    logger: input.logger.child({ component: 'ai-models' }),
    repository: new JsonAiModelCatalogRepository(input.paths.aiModels),
  });
  const runners =
    input.aiRunners ??
    createCliRunnerRegistry({ location: 'local', detector, modelAvailability: models });
  return { runners, models };
};
