import { randomUUID } from 'node:crypto';
import { type Stats, constants } from 'node:fs';
import { type FileHandle, lstat, open, rename, rm } from 'node:fs/promises';
import { dirname } from 'node:path';
import { ConfigurationError } from '../config/configuration-error';
import { isMine, isMissing, isOpenToOthers, readStats } from './file-access';
import { ensurePrivateDirectory } from './private-directory';

const PRIVATE_FILE_MODE = 0o600;
const WITHOUT_SURPRISES = constants.O_NOFOLLOW | constants.O_NONBLOCK;

const refuseUnexpected = (path: string, stats: Stats): void => {
  if (stats.isSymbolicLink()) {
    throw new ConfigurationError(`Súbor ${path} je symbolický odkaz. Nahraď ho obyčajným súborom.`);
  }
  if (!stats.isFile()) {
    throw new ConfigurationError(`Cesta ${path} nie je obyčajný súbor.`);
  }
  if (!isMine(stats)) {
    throw new ConfigurationError(`Súbor ${path} nepatrí používateľovi, pod ktorým služba beží.`);
  }
  if (isOpenToOthers(stats)) {
    throw new ConfigurationError(
      `Súbor ${path} môžu čítať aj iní používatelia. Spusti: chmod 600 "${path}"`,
    );
  }
};

export const privateFileExists = async (path: string): Promise<boolean> => {
  const stats = await readStats(path, lstat);
  if (stats === null) {
    return false;
  }
  refuseUnexpected(path, stats);
  return true;
};

export const checkPrivateFile = async (path: string): Promise<void> => {
  await privateFileExists(path);
};

const openPrivateFile = async (path: string, flags: number): Promise<FileHandle | null> => {
  await checkPrivateFile(path);
  const file = await open(path, flags | WITHOUT_SURPRISES, PRIVATE_FILE_MODE).catch(
    (error: unknown) => {
      if (isMissing(error)) {
        return null;
      }
      throw new ConfigurationError(`Súbor ${path} sa nedá otvoriť.`);
    },
  );
  if (file === null) {
    return null;
  }
  try {
    refuseUnexpected(path, await file.stat());
    return file;
  } catch (error) {
    await file.close();
    throw error;
  }
};

export const ensurePrivateFile = async (path: string): Promise<void> => {
  const file = await openPrivateFile(path, constants.O_RDWR | constants.O_CREAT);
  await file?.close();
};

export const readPrivateFile = async (path: string): Promise<string | null> => {
  const file = await openPrivateFile(path, constants.O_RDONLY);
  if (file === null) {
    return null;
  }
  try {
    return await file.readFile('utf8');
  } finally {
    await file.close();
  }
};

export interface StagedWrite {
  commit(): Promise<void>;
  discard(): Promise<void>;
}

const writeDurably = async (path: string, content: string): Promise<void> => {
  const file = await open(path, 'wx', PRIVATE_FILE_MODE);
  try {
    await file.writeFile(content, 'utf8');
    await file.sync();
  } finally {
    await file.close();
  }
};

export const stagePrivateFile = async (path: string, content: string): Promise<StagedWrite> => {
  await ensurePrivateDirectory(dirname(path));
  await checkPrivateFile(path);
  const temporaryPath = `${path}.${randomUUID()}.tmp`;
  const discard = (): Promise<void> => rm(temporaryPath, { force: true });
  try {
    await writeDurably(temporaryPath, content);
  } catch (error) {
    await discard();
    throw error;
  }
  return { commit: () => rename(temporaryPath, path), discard };
};

export const writePrivateFile = async (path: string, content: string): Promise<void> => {
  const staged = await stagePrivateFile(path, content);
  try {
    await staged.commit();
  } catch (error) {
    await staged.discard();
    throw error;
  }
};
