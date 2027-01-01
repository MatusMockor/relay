import { MAX_AGENT_WORK_FILE_BYTES, MAX_AGENT_WORK_FILES } from '@relay/shared';
import { inputsFromFiles } from '../../compose/attachments/attachment-inputs';
import {
  isLocked,
  newWork,
  restoreFiles,
  setFiles,
  setReadingFiles,
  type WorkFile,
} from '../state/new-work-store';
import type { SentFile } from '../state/new-work-draft';
import { matchFiles, missingFiles } from './sent-files';

const TOO_MANY = `Naraz sa dá priložiť najviac ${String(MAX_AGENT_WORK_FILES)} súborov.`;

const digestOf = async (bytes: Uint8Array<ArrayBuffer>): Promise<string> =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');

const readUpload = async (file: File): Promise<WorkFile[]> =>
  Promise.all(
    inputsFromFiles([file]).map(async ({ filename, contentType, blob }) => {
      const bytes = new Uint8Array(await blob.arrayBuffer());
      return { name: filename, mimeType: contentType, bytes, digest: await digestOf(bytes) };
    }),
  );

const problemOf = ({ name, size }: File): string | null => {
  if (size === 0) {
    return `Súbor ${name} je prázdny.`;
  }
  return size > MAX_AGENT_WORK_FILE_BYTES ? `Súbor ${name} je väčší ako 10 MB.` : null;
};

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

const notSent = ({ name }: Pick<File, 'name'>): string =>
  `Súbor ${name} nie je ten, ktorý sa posielal.`;

const returnFiles = async (
  picked: readonly File[],
  missing: readonly SentFile[],
): Promise<readonly string[]> => {
  const isWanted = (file: File): boolean =>
    inputsFromFiles([file]).some(({ filename }) =>
      missing.some(({ name, size }) => name === filename && size === file.size),
    );
  const wanted = picked.filter(isWanted).slice(0, MAX_AGENT_WORK_FILES);
  const { uploads, unread } = await readAll(wanted);
  const { attempt, files } = newWork();
  if (attempt === null || attempt.source === 't3') {
    return unread;
  }
  const { found } = matchFiles(attempt.files, [...files, ...uploads]);
  restoreFiles(found);
  const strange = [
    ...picked.filter((file) => !isWanted(file)),
    ...uploads.filter((upload) => !found.includes(upload)),
  ];
  return [...strange.map(notSent), ...unread];
};

export const addFiles = async (picked: readonly File[]): Promise<readonly string[]> => {
  const state = newWork();
  if (picked.length === 0 || state.readingFiles) {
    return [];
  }
  const missing = missingFiles(state);
  if (missing.length > 0) {
    return returnFiles(picked, missing);
  }
  if (isLocked(state)) {
    return [];
  }
  const usable = picked.filter((file) => problemOf(file) === null);
  const accepted = usable.slice(0, MAX_AGENT_WORK_FILES - state.files.length);
  const refused = picked.map(problemOf).filter((problem) => problem !== null);
  const { uploads, unread } = await readAll(accepted);
  setFiles([...newWork().files, ...uploads]);
  return [...refused, ...(accepted.length < usable.length ? [TOO_MANY] : []), ...unread];
};

export const removeFile = (index: number): void => {
  setFiles(newWork().files.filter((_file, position) => position !== index));
};
