import { Directory, File, Paths } from 'expo-file-system';
import { ATTACHMENT_CACHE_FOLDER } from '../../src/platform/attachment-cache';

export const attachmentCacheRoot = (): Directory =>
  new Directory(Paths.cache, ATTACHMENT_CACHE_FOLDER);

const filesIn = (directory: Directory): string[] =>
  directory
    .list()
    .flatMap((entry) => (entry instanceof File ? [entry.uri] : filesIn(new Directory(entry.uri))));

export const filesInCache = (): string[] => filesIn(new Directory(Paths.cache));

export const clearAttachmentCache = (): void => {
  const root = attachmentCacheRoot();
  if (root.exists) {
    root.delete();
  }
};
