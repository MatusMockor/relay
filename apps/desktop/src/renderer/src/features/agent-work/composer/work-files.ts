import {
  type AgentWorkUpload,
  MAX_AGENT_WORK_FILE_BYTES,
  MAX_AGENT_WORK_FILES,
} from '@relay/shared';
import { readBlobBytes } from '../../../lib/read-blob';
import { inputsFromFiles } from '../../compose/attachments/attachment-inputs';

export interface WorkFileDraft {
  readonly key: string;
  readonly name: string;
  readonly mimeType: string;
  readonly content: Blob;
}

export interface FileAdmission {
  readonly files: readonly WorkFileDraft[];
  readonly problems: readonly string[];
}

export const TOO_MANY_FILES = `Naraz sa dá priložiť najviac ${String(MAX_AGENT_WORK_FILES)} súborov.`;

export const tooLargeFile = (name: string): string => `Súbor ${name} je väčší ako 10 MB.`;

export const admitFiles = (
  known: readonly WorkFileDraft[],
  added: readonly File[],
): FileAdmission =>
  inputsFromFiles(added).reduce<FileAdmission>(
    ({ files, problems }, { filename, contentType, blob }) => {
      if (blob.size > MAX_AGENT_WORK_FILE_BYTES) {
        return { files, problems: [...problems, tooLargeFile(filename)] };
      }
      if (files.length >= MAX_AGENT_WORK_FILES) {
        return { files, problems: [...new Set([...problems, TOO_MANY_FILES])] };
      }
      const file = {
        key: crypto.randomUUID(),
        name: filename,
        mimeType: contentType,
        content: blob,
      };
      return { files: [...files, file], problems };
    },
    { files: known, problems: [] },
  );

export const uploadsOf = (files: readonly WorkFileDraft[]): Promise<AgentWorkUpload[]> =>
  Promise.all(
    files.map(async ({ name, mimeType, content }) => ({
      name,
      mimeType,
      bytes: await readBlobBytes(content),
    })),
  );
