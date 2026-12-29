import type { DefaultModelRepository, ModelReference } from '@relay/agent-launch';
import { openBridgeDatabase, SqliteDefaultModelRepository } from '@relay/discord-bridge';

export class ServiceDefaultModels implements DefaultModelRepository {
  constructor(
    private readonly dataDir: string,
    private readonly migrationsFolder: string,
  ) {}

  find(): Promise<ModelReference | null> {
    return this.use((repository) => repository.find());
  }

  save(model: ModelReference): Promise<void> {
    return this.use((repository) => repository.save(model));
  }

  private async use<Value>(
    work: (repository: DefaultModelRepository) => Promise<Value>,
  ): Promise<Value> {
    const database = await openBridgeDatabase(this.dataDir, this.migrationsFolder);
    try {
      return await work(new SqliteDefaultModelRepository(database.db));
    } finally {
      database.close();
    }
  }
}
