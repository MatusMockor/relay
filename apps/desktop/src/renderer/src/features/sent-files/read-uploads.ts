import { readBlobBytes } from '../../lib/read-blob';
import { inputsFromFiles } from '../compose/attachments/attachment-inputs';
import type { WorkFile } from './sent-files';

export interface ReadUploads {
  readonly uploads: readonly WorkFile[];
  readonly unread: readonly string[];
}

export interface UploadContent {
  readonly name: string;
  readonly mimeType: string;
  readonly content: Blob;
}

const digestOf = async (bytes: Uint8Array<ArrayBuffer>): Promise<string> =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');

export const readUpload = async ({ name, mimeType, content }: UploadContent): Promise<WorkFile> => {
  const bytes = await readBlobBytes(content);
  return { name, mimeType, bytes, digest: await digestOf(bytes) };
};

const readFile = (file: File): Promise<WorkFile[]> =>
  Promise.all(
    inputsFromFiles([file]).map(({ filename, contentType, blob }) =>
      readUpload({ name: filename, mimeType: contentType, content: blob }),
    ),
  );

export const readUploads = async (files: readonly File[]): Promise<ReadUploads> => {
  const read = await Promise.allSettled(files.map(readFile));
  return {
    uploads: read.flatMap((result) => (result.status === 'fulfilled' ? result.value : [])),
    unread: files
      .filter((_file, index) => read[index]?.status === 'rejected')
      .map(({ name }) => `Súbor ${name} sa nepodarilo načítať.`),
  };
};
