import {
  type AgentWorkSourceKind,
  MAX_AGENT_WORK_FILE_BYTES,
  MAX_AGENT_WORK_FILES,
} from '@relay/shared';
import { inputsFromFiles } from '../../compose/attachments/attachment-inputs';
import { emptyFile, isRefusedEmpty } from '../../sent-files/empty-files';
import { readUpload } from '../../sent-files/read-uploads';
import type { WorkFile } from '../../sent-files/sent-files';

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
  source: AgentWorkSourceKind,
): FileAdmission =>
  inputsFromFiles(added).reduce<FileAdmission>(
    ({ files, problems }, { filename, contentType, blob }) => {
      if (blob.size > MAX_AGENT_WORK_FILE_BYTES) {
        return { files, problems: [...problems, tooLargeFile(filename)] };
      }
      if (isRefusedEmpty(source, { size: blob.size, mimeType: contentType })) {
        return { files, problems: [...problems, emptyFile(filename)] };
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

export const draftOfUpload = ({ name, mimeType, bytes }: WorkFile): WorkFileDraft => ({
  key: crypto.randomUUID(),
  name,
  mimeType,
  content: new Blob([bytes], { type: mimeType }),
});

export const uploadsOf = (files: readonly WorkFileDraft[]): Promise<WorkFile[]> =>
  Promise.all(files.map(readUpload));
