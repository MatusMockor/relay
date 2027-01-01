import {
  type AgentWorkUpload,
  MAX_AGENT_WORK_FILE_BYTES,
  MAX_AGENT_WORK_FILES,
} from '@relay/shared';
import { inputsFromFiles } from '../../compose/attachments/attachment-inputs';
import { isLocked, newWork, setFiles, setReadingFiles } from '../state/new-work-store';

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

export const addFiles = async (picked: readonly File[]): Promise<readonly string[]> => {
  const state = newWork();
  if (picked.length === 0 || isLocked(state) || state.readingFiles) {
    return [];
  }
  const small = picked.filter(fits);
  const accepted = small.slice(0, MAX_AGENT_WORK_FILES - state.files.length);
  const refused = picked
    .filter((file) => !fits(file))
    .map(({ name }) => `Súbor ${name} je väčší ako 10 MB.`);
  setReadingFiles(true);
  const read = await Promise.allSettled(accepted.map(readUpload));
  setReadingFiles(false);
  setFiles([
    ...newWork().files,
    ...read.flatMap((result) => (result.status === 'fulfilled' ? result.value : [])),
  ]);
  const unread = accepted
    .filter((_file, index) => read[index]?.status === 'rejected')
    .map(({ name }) => `Súbor ${name} sa nepodarilo načítať.`);
  return [...refused, ...(accepted.length < small.length ? [TOO_MANY] : []), ...unread];
};

export const removeFile = (index: number): void => {
  setFiles(newWork().files.filter((_file, position) => position !== index));
};
