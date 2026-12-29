import type { AiModelCatalogRepository } from '@relay/engine';
import { AiModelCatalogSchema, type AiRunnerModels } from '@relay/shared/domain';
import { JsonFile } from '../storage/json-file';

export class JsonAiModelCatalogRepository implements AiModelCatalogRepository {
  private readonly file: JsonFile<typeof AiModelCatalogSchema>;

  constructor(path: string) {
    this.file = new JsonFile(path, AiModelCatalogSchema);
  }

  async load(): Promise<readonly AiRunnerModels[]> {
    return (await this.file.read()) ?? [];
  }

  save(entries: readonly AiRunnerModels[]): Promise<void> {
    return this.file.write([...entries]);
  }
}
