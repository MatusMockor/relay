import type { Stats } from 'node:fs';
import { ConfigurationError } from '../config/configuration-error';

const ACCESS_FOR_OTHERS = 0o077;

export const isMissing = (error: unknown): boolean =>
  error instanceof Error && 'code' in error && error.code === 'ENOENT';

export const readStats = async (
  path: string,
  read: (path: string) => Promise<Stats>,
): Promise<Stats | null> => {
  try {
    return await read(path);
  } catch (error) {
    if (isMissing(error)) {
      return null;
    }
    throw new ConfigurationError(`Cesta ${path} sa nedá skontrolovať.`);
  }
};

export const isMine = ({ uid }: Stats): boolean => {
  const me = process.getuid?.();
  return me === undefined || uid === me;
};

export const isOpenToOthers = ({ mode }: Stats): boolean => (mode & ACCESS_FOR_OTHERS) !== 0;
