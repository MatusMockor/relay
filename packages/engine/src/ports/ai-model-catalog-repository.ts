import type { AiRunnerModels } from '@relay/shared/domain';

export interface AiModelCatalogRepository {
  load(): Promise<readonly AiRunnerModels[]>;
  save(entries: readonly AiRunnerModels[]): Promise<void>;
}
