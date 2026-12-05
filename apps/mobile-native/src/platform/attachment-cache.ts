import type { AttachmentId } from '@relay/shared';
import { Directory, File, Paths } from 'expo-file-system';

export const ATTACHMENT_CACHE_FOLDER = 'attachments';
const DAY_MS = 86_400_000;

export interface AttachmentCache {
  write(attachmentId: AttachmentId, name: string, contentBase64: string): Promise<string>;
  remove(attachmentId: AttachmentId): void;
  sweep(olderThanMs?: number): Promise<void>;
}

const PLAIN_NAME = /^[^/\\\0]+$/;

const isPlainName = (name: string): boolean =>
  PLAIN_NAME.test(name) && name !== '.' && name !== '..';

const modifiedAt = (entry: Directory | File): number => entry.info().modificationTime ?? 0;

const deleteQuietly = (entry: Directory | File): void => {
  try {
    entry.delete();
  } catch {
    return;
  }
};

export class ExpoAttachmentCache implements AttachmentCache {
  private readonly root = new Directory(Paths.cache, ATTACHMENT_CACHE_FOLDER);

  constructor(private readonly now: () => number = Date.now) {}

  async write(attachmentId: AttachmentId, name: string, contentBase64: string): Promise<string> {
    if (!isPlainName(name)) {
      throw new Error('The attachment name leaves its cache folder');
    }
    const folder = new Directory(this.root, attachmentId);
    const file = new File(folder, name);
    this.remove(attachmentId);
    folder.create({ intermediates: true });
    await file.write(contentBase64, { encoding: 'base64' });
    return file.uri;
  }

  remove(attachmentId: AttachmentId): void {
    const folder = new Directory(this.root, attachmentId);
    if (folder.exists) {
      deleteQuietly(folder);
    }
  }

  sweep(olderThanMs: number = DAY_MS): Promise<void> {
    try {
      this.sweepOlderThan(this.now() - olderThanMs);
    } catch {
      return Promise.resolve();
    }
    return Promise.resolve();
  }

  private sweepOlderThan(cutoff: number): void {
    if (!this.root.exists) {
      return;
    }
    this.root
      .list()
      .filter((entry) => modifiedAt(entry) <= cutoff)
      .forEach(deleteQuietly);
  }
}
