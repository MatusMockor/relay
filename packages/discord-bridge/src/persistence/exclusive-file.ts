import Database from 'better-sqlite3';
import { isBusy } from './retry-while-busy';

const FILE_VERSION = 1;

export interface ExclusiveFile {
  release(): void;
}

export const holdExclusively = (path: string): ExclusiveFile | null => {
  const holder = new Database(path, { timeout: 0 });
  try {
    holder.pragma('locking_mode = EXCLUSIVE');
    holder.pragma(`user_version = ${String(FILE_VERSION)}`);
  } catch (error) {
    holder.close();
    if (isBusy(error)) {
      return null;
    }
    throw error;
  }
  return {
    release: () => {
      holder.close();
    },
  };
};
