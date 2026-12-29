import type { DefaultModelRepository, ModelReference } from '@relay/agent-launch';
import { openBridgeDatabase, SqliteDefaultModelRepository } from '@relay/discord-bridge';
import { ConflictError } from '@relay/engine';
import type { DataFolders } from './setup/data-folders';
import type { DiscordSettingsStore } from './setup/discord-settings-store';

export interface ServiceDefaultModelsDeps {
  readonly settings: Pick<DiscordSettingsStore, 'load'>;
  readonly folders: Pick<DataFolders, 'pathOf'>;
  readonly migrationsFolder: string;
}

export class ServiceDefaultModels implements DefaultModelRepository {
  constructor(private readonly deps: ServiceDefaultModelsDeps) {}

  async find(): Promise<ModelReference | null> {
    const settings = await this.deps.settings.load();
    return settings && this.use(settings.dataFolder, (repository) => repository.find());
  }

  async save(model: ModelReference): Promise<void> {
    const settings = await this.deps.settings.load();
    if (settings === null) {
      throw new ConflictError('Najprv over token bota a ulož aplikáciu.');
    }
    await this.use(settings.dataFolder, (repository) => repository.save(model));
  }

  private async use<Value>(
    folder: string,
    work: (repository: DefaultModelRepository) => Promise<Value>,
  ): Promise<Value> {
    const { folders, migrationsFolder } = this.deps;
    const database = await openBridgeDatabase(folders.pathOf(folder), migrationsFolder);
    try {
      return await work(new SqliteDefaultModelRepository(database.db));
    } finally {
      database.close();
    }
  }
}
