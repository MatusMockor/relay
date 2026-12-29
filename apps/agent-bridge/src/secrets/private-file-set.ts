import { rm } from 'node:fs/promises';
import { ConfigurationError } from '../config/configuration-error';
import {
  type StagedWrite,
  readPrivateFile,
  stagePrivateFile,
  writePrivateFile,
} from './private-file';

export interface PrivateFileContent {
  readonly path: string;
  readonly content: string;
}

export class PartialWriteError extends ConfigurationError {}

interface StagedFile extends StagedWrite {
  readonly path: string;
  restore(): Promise<void>;
}

const restorer = (path: string, previous: string | null) => (): Promise<void> => {
  if (previous === null) {
    return rm(path, { force: true });
  }
  return writePrivateFile(path, previous);
};

const stage = async ({ path, content }: PrivateFileContent): Promise<StagedFile> => {
  const previous = await readPrivateFile(path);
  const staged = await stagePrivateFile(path, content);
  return { ...staged, path, restore: restorer(path, previous) };
};

const discardAll = async (files: readonly StagedFile[]): Promise<void> => {
  await Promise.allSettled(files.map((file) => file.discard()));
};

const restoreAll = async (files: readonly StagedFile[]): Promise<void> => {
  const results = await Promise.allSettled(files.map((file) => file.restore()));
  const damaged = files.filter((_file, index) => results[index]?.status === 'rejected');
  if (damaged.length === 0) {
    return;
  }
  const paths = damaged.map(({ path }) => path).join(', ');
  throw new PartialWriteError(
    `Uloženie zlyhalo a pôvodný obsah sa nepodarilo vrátiť: ${paths}. Skontroluj nastavenie a spusti setup znova.`,
  );
};

const commitAll = async (files: readonly StagedFile[]): Promise<void> => {
  const committed: StagedFile[] = [];
  try {
    for (const file of files) {
      await file.commit();
      committed.push(file);
    }
  } catch (error) {
    await discardAll(files);
    await restoreAll(committed);
    throw error;
  }
};

export const stagePrivateFiles = async (
  contents: readonly PrivateFileContent[],
): Promise<StagedWrite> => {
  const files: StagedFile[] = [];
  try {
    for (const content of contents) {
      files.push(await stage(content));
    }
  } catch (error) {
    await discardAll(files);
    throw error;
  }
  return { commit: () => commitAll(files), discard: () => discardAll(files) };
};
