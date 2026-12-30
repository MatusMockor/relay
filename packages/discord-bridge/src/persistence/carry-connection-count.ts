import type { BridgeConfig } from '../config/bridge-config';
import { isSameFile } from '../secrets/file-access';
import { withDatabaseCopy } from './database-copy';
import { FileIdentifyWindowRepository } from './file-identify-window-repository';
import { SqliteIdentifyWindowRepository } from './sqlite-identify-window-repository';

export const carryConnectionCount = async ({
  applicationId,
  dataDir,
  migrationsFolder,
  sharedDir,
}: BridgeConfig): Promise<void> => {
  const shared = new FileIdentifyWindowRepository(sharedDir);
  if ((await isSameFile(sharedDir, dataDir)) || (await shared.find(applicationId)) !== null) {
    return;
  }
  const window = await withDatabaseCopy(
    { from: sharedDir, workDir: dataDir, migrationsFolder },
    ({ db }) => new SqliteIdentifyWindowRepository(db).find(applicationId),
  );
  if (window !== null) {
    await shared.save(applicationId, window, new AbortController().signal);
  }
};
