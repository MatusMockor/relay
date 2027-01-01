import { MAX_AGENT_WORK_FILE_BYTES, MAX_AGENT_WORK_FILES } from '@relay/shared';
import { emptyFile } from '../../sent-files/empty-files';
import { readUploads } from '../../sent-files/read-uploads';
import { returnFiles } from '../../sent-files/return-files';
import {
  isLocked,
  newWork,
  restoreFiles,
  setFiles,
  setReadingFiles,
} from '../state/new-work-store';
import { missingFiles } from './sent-files';

const TOO_MANY = `Naraz sa dá priložiť najviac ${String(MAX_AGENT_WORK_FILES)} súborov.`;

const problemOf = ({ name, size }: File): string | null => {
  if (size === 0) {
    return emptyFile(name);
  }
  return size > MAX_AGENT_WORK_FILE_BYTES ? `Súbor ${name} je väčší ako 10 MB.` : null;
};

const whileReading = async <Result>(read: () => Promise<Result>): Promise<Result> => {
  setReadingFiles(true);
  try {
    return await read();
  } finally {
    setReadingFiles(false);
  }
};

const takeBack = async (picked: readonly File[]): Promise<readonly string[]> => {
  const { attempt, files } = newWork();
  if (attempt === null || attempt.source === 't3') {
    return [];
  }
  const { found, problems } = await whileReading(() => returnFiles(picked, attempt.files, files));
  if (newWork().attempt === attempt) {
    restoreFiles(found);
  }
  return problems;
};

export const addFiles = async (picked: readonly File[]): Promise<readonly string[]> => {
  const state = newWork();
  if (picked.length === 0 || state.readingFiles) {
    return [];
  }
  if (missingFiles(state).length > 0) {
    return takeBack(picked);
  }
  if (isLocked(state)) {
    return [];
  }
  const usable = picked.filter((file) => problemOf(file) === null);
  const accepted = usable.slice(0, MAX_AGENT_WORK_FILES - state.files.length);
  const refused = picked.map(problemOf).filter((problem) => problem !== null);
  const { uploads, unread } = await whileReading(() => readUploads(accepted));
  setFiles([...newWork().files, ...uploads]);
  return [...refused, ...(accepted.length < usable.length ? [TOO_MANY] : []), ...unread];
};

export const removeFile = (index: number): void => {
  setFiles(newWork().files.filter((_file, position) => position !== index));
};
