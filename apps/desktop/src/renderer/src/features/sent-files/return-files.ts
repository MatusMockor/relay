import { MAX_AGENT_WORK_FILES } from '@relay/shared';
import { inputsFromFiles } from '../compose/attachments/attachment-inputs';
import { readUploads } from './read-uploads';
import { matchFiles, type SentFile, type WorkFile } from './sent-files';

export interface ReturnedFiles {
  readonly found: readonly WorkFile[];
  readonly problems: readonly string[];
}

const notSent = ({ name }: Pick<File, 'name'>): string =>
  `Súbor ${name} nie je ten, ktorý sa posielal.`;

export const returnFiles = async (
  picked: readonly File[],
  sent: readonly SentFile[],
  known: readonly WorkFile[],
): Promise<ReturnedFiles> => {
  const { missing } = matchFiles(sent, known);
  const isWanted = (file: File): boolean =>
    inputsFromFiles([file]).some(({ filename }) =>
      missing.some(({ name, size }) => name === filename && size === file.size),
    );
  const wanted = picked.filter(isWanted).slice(0, MAX_AGENT_WORK_FILES);
  const { uploads, unread } = await readUploads(wanted);
  const { found } = matchFiles(sent, [...known, ...uploads]);
  const strange = [
    ...picked.filter((file) => !isWanted(file)),
    ...uploads.filter((upload) => !found.includes(upload)),
  ];
  return { found, problems: [...strange.map(notSent), ...unread] };
};
