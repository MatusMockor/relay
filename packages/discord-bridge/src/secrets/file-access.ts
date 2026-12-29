import type { Stats } from 'node:fs';
import { stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { ConfigurationError } from '../config/configuration-error';

const ACCESS_FOR_OTHERS = 0o077;

export const hasErrorCode = (error: unknown, code: string): boolean =>
  error instanceof Error && 'code' in error && error.code === code;

export const isMissing = (error: unknown): boolean => hasErrorCode(error, 'ENOENT');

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

export const isSameFile = async (first: string, second: string): Promise<boolean> => {
  if (resolve(first) === resolve(second)) {
    return true;
  }
  const [one, other] = await Promise.all([readStats(first, stat), readStats(second, stat)]);
  return one !== null && other !== null && one.ino === other.ino && one.dev === other.dev;
};

export const isMine = ({ uid }: Stats): boolean => {
  const me = process.getuid?.();
  return me === undefined || uid === me;
};

export const isOpenToOthers = ({ mode }: Stats): boolean => (mode & ACCESS_FOR_OTHERS) !== 0;
