import { readBridgeDatabase } from './bridge-database';
import {
  type LaunchHistoryEntry,
  type LaunchHistoryQuery,
  SqliteLaunchHistoryRepository,
} from './sqlite-launch-history-repository';

export const readLaunchHistory = async (
  dataDir: string,
  query: LaunchHistoryQuery,
): Promise<LaunchHistoryEntry[]> => {
  const entries = await readBridgeDatabase(dataDir, (db) =>
    new SqliteLaunchHistoryRepository(db).recent(query),
  );
  return entries ?? [];
};
