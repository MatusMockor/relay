import {
  type AgentWorkUpload,
  MAX_AGENT_WORK_FILE_BYTES,
  MAX_AGENT_WORK_FILES,
} from '@relay/shared';
import { inputsFromFiles } from '../../compose/attachments/attachment-inputs';
import {
  isLocked,
  newWork,
  restoreFiles,
  setFiles,
  setReadingFiles,
} from '../state/new-work-store';
import { matchFiles, missingFiles } from './sent-files';

const TOO_MANY = `Naraz sa dá priložiť najviac ${String(MAX_AGENT_WORK_FILES)} súborov.`;

const readUpload = async (file: File): Promise<AgentWorkUpload[]> =>
  Promise.all(
    inputsFromFiles([file]).map(async ({ filename, contentType, blob }) => ({
      name: filename,
      mimeType: contentType,
      bytes: new Uint8Array(await blob.arrayBuffer()),
    })),
  );

const fits = (file: File): boolean => file.size <= MAX_AGENT_WORK_FILE_BYTES;

const readAll = async (files: readonly File[]) => {
  setReadingFiles(true);
  const read = await Promise.allSettled(files.map(readUpload));
  setReadingFiles(false);
  return {
    uploads: read.flatMap((result) => (result.status === 'fulfilled' ? result.value : [])),
    unread: files
      .filter((_file, index) => read[index]?.status === 'rejected')
      .map(({ name }) => `Súbor ${name} sa nepodarilo načítať.`),
  };
};

const returnFiles = async (picked: readonly File[]): Promise<readonly string[]> => {
  const { uploads, unread } = await readAll(picked.filter(fits));
  const { attempt, files } = newWork();
  if (attempt === null || attempt.source === 't3') {
    return unread;
  }
  const known = matchFiles(attempt.files, [...files, ...uploads]).found;
  restoreFiles(known);
  const strange = picked
    .filter(({ name }) => !known.some((file) => file.name === name))
    .filter(({ name }) => !unread.some((problem) => problem.includes(name)))
    .map(({ name }) => `Súbor ${name} nie je ten, ktorý sa posielal.`);
  return [...strange, ...unread];
};

export const addFiles = async (picked: readonly File[]): Promise<readonly string[]> => {
  const state = newWork();
  if (picked.length === 0 || state.readingFiles) {
    return [];
  }
  if (missingFiles(state).length > 0) {
    return returnFiles(picked);
  }
  if (isLocked(state)) {
    return [];
  }
  const small = picked.filter(fits);
  const accepted = small.slice(0, MAX_AGENT_WORK_FILES - state.files.length);
  const refused = picked
    .filter((file) => !fits(file))
    .map(({ name }) => `Súbor ${name} je väčší ako 10 MB.`);
  const { uploads, unread } = await readAll(accepted);
  setFiles([...newWork().files, ...uploads]);
  return [...refused, ...(accepted.length < small.length ? [TOO_MANY] : []), ...unread];
};

export const removeFile = (index: number): void => {
  setFiles(newWork().files.filter((_file, position) => position !== index));
};
