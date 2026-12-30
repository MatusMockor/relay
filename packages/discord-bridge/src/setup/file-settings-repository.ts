import { rm } from 'node:fs/promises';
import { parseBridgeEnv } from '../config/bridge-env';
import { ensurePrivateDirectory } from '../secrets/private-directory';
import { stagePrivateFiles } from '../secrets/private-file-set';
import { nonEmpty, planSettings } from './plan-settings';
import type {
  PreparedSettings,
  SettingsRepository,
  SetupDraft,
  StoredSettings,
} from './settings-repository';
import type { SetupPaths } from './setup-paths';
import { readStoredFiles } from './stored-files';
import { isCreatedTokenFile, newTokenFile } from './token-file';

export class FileSettingsRepository implements SettingsRepository {
  private tokenFile: string;

  constructor(private readonly paths: SetupPaths) {
    this.tokenFile = newTokenFile(paths);
  }

  async load(): Promise<StoredSettings | null> {
    const files = await readStoredFiles(this.paths);
    if (!files.exists) {
      return null;
    }
    return {
      applicationId: nonEmpty(files.values['DISCORD_APPLICATION_ID']),
      ownerId: nonEmpty(files.values['DISCORD_OWNER_ID']),
      botToken: files.inlineToken ?? files.fileToken,
    };
  }

  async prepare(draft: SetupDraft): Promise<PreparedSettings> {
    const files = await readStoredFiles(this.paths);
    const plan = planSettings(files, draft, this.paths, this.tokenFile);
    const { dataDir, values, changes, contents, replacedTokenFile } = plan;
    parseBridgeEnv(values);
    return {
      replacesExisting: files.exists,
      changes,
      commit: async () => {
        await ensurePrivateDirectory(dataDir);
        const staged = await stagePrivateFiles(contents);
        await staged.commit();
        this.tokenFile = newTokenFile(this.paths);
        await this.removeCreated(replacedTokenFile);
      },
    };
  }

  private async removeCreated(tokenFile: string | null): Promise<void> {
    if (tokenFile !== null && isCreatedTokenFile(this.paths, tokenFile)) {
      await rm(tokenFile, { force: true }).catch(() => undefined);
    }
  }
}
