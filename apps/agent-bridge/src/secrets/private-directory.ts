import { mkdir, stat } from 'node:fs/promises';
import { ConfigurationError } from '../config/configuration-error';
import { isMine, isOpenToOthers, readStats } from './file-access';

const PRIVATE_DIRECTORY_MODE = 0o700;

export const checkPrivateDirectory = async (path: string): Promise<void> => {
  const stats = await readStats(path, stat);
  if (stats === null) {
    return;
  }
  if (!stats.isDirectory()) {
    throw new ConfigurationError(`Cesta ${path} nie je priečinok.`);
  }
  if (!isMine(stats)) {
    throw new ConfigurationError(
      `Priečinok ${path} nepatrí používateľovi, pod ktorým služba beží. Nastav vlastný priečinok.`,
    );
  }
  if (isOpenToOthers(stats)) {
    throw new ConfigurationError(
      `Priečinok ${path} je prístupný aj iným používateľom. Spusti: chmod 700 "${path}"`,
    );
  }
};

export const ensurePrivateDirectory = async (path: string): Promise<void> => {
  await mkdir(path, { recursive: true, mode: PRIVATE_DIRECTORY_MODE }).catch((error: unknown) => {
    if (error instanceof Error && 'code' in error && error.code === 'EEXIST') {
      return;
    }
    throw error;
  });
  await checkPrivateDirectory(path);
};
