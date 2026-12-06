import { ValidationError } from '@relay/engine';
import type { AttachmentFiles } from './attachment-files';

const FOLDER = /^[a-z0-9-]{8,64}$/;
const NAME = /^[^/\\\0]{1,255}$/;

const isPlainName = (name: string): boolean => NAME.test(name) && name !== '.' && name !== '..';

export class AttachmentCache {
  private readonly opened = new Set<string>();

  constructor(readonly files: AttachmentFiles) {}

  newFolder(nonce: string): string {
    if (!FOLDER.test(nonce)) {
      throw new ValidationError('The attachment folder is not a nonce');
    }
    this.opened.add(nonce);
    return nonce;
  }

  sweep(olderThanMs: number, now: number): number {
    const stale = this.files
      .list()
      .filter((entry) => !this.opened.has(entry.name) || now - entry.modifiedAt > olderThanMs);
    return stale.filter((entry) => {
      this.opened.delete(entry.name);
      return this.files.remove(entry.name);
    }).length;
  }

  published(folder: string, name: string): string {
    if (!FOLDER.test(folder) || !isPlainName(name)) {
      throw new ValidationError('The attachment path leaves the attachment cache');
    }
    return `${folder}/${name}`;
  }
}
