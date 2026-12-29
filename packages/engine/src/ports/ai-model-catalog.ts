import type { AiRunnerKind, AiRunnerModels } from '@relay/shared/domain';

export interface AiModelAvailability {
  offers(runner: AiRunnerKind, modelId: string): Promise<boolean>;
}

export interface AiModelCatalog extends AiModelAvailability {
  list(): Promise<AiRunnerModels[]>;
  refresh(): Promise<AiRunnerModels[]>;
}
