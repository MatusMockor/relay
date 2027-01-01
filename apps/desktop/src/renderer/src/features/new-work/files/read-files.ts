import { MAX_AGENT_WORK_FILE_BYTES, MAX_AGENT_WORK_FILES } from '@relay/shared';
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

const fits = (file: File): boolean => file.size <= MAX_AGENT_WORK_FILE_BYTES;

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
  const small = picked.filter(fits);
  const accepted = small.slice(0, MAX_AGENT_WORK_FILES - state.files.length);
  const refused = picked
    .filter((file) => !fits(file))
    .map(({ name }) => `Súbor ${name} je väčší ako 10 MB.`);
  const { uploads, unread } = await whileReading(() => readUploads(accepted));
  setFiles([...newWork().files, ...uploads]);
  return [...refused, ...(accepted.length < small.length ? [TOO_MANY] : []), ...unread];
};

export const removeFile = (index: number): void => {
  setFiles(newWork().files.filter((_file, position) => position !== index));
};
