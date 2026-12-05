import type { AttachmentId } from '@relay/shared';
import { Directory, File, Paths } from 'expo-file-system';

export const ATTACHMENT_CACHE_FOLDER = 'attachments';
const PARTIAL_NAME = '.part';
const OPEN_MAX_AGE_MS = 10 * 60_000;

export interface CachedAttachment {
  readonly uri: string;
  remove(): void;
}

export interface AttachmentCache {
  write(attachmentId: AttachmentId, name: string, contentBase64: string): Promise<CachedAttachment>;
  sweep(): Promise<void>;
}

export interface ExpoAttachmentCacheOptions {
  readonly nonce?: () => string;
  readonly now?: () => number;
}

interface OpenFolder {
  readonly folder: Directory;
  readonly openedAt: number;
}

const PLAIN_NAME = /^[^/\\\0]+$/;

let openSequence = 0;

const nextNonce = (): string => {
  openSequence += 1;
  return `${Date.now().toString(36)}-${openSequence.toString(36)}`;
};

const isPlainName = (name: string): boolean =>
  PLAIN_NAME.test(name) && name !== '.' && name !== '..';

const deleteQuietly = (entry: Directory | File): void => {
  try {
    entry.delete();
  } catch {
    return;
  }
};

const writeThenMove = async (folder: Directory, name: string, contentBase64: string) => {
  const partial = new File(folder, PARTIAL_NAME);
  const final = new File(folder, name);
  await partial.write(contentBase64, { encoding: 'base64' });
  await partial.move(final);
  return final.uri;
};

export class ExpoAttachmentCache implements AttachmentCache {
  private readonly root = new Directory(Paths.cache, ATTACHMENT_CACHE_FOLDER);
  private readonly nonce: () => string;
  private readonly now: () => number;
  private opens: OpenFolder[] = [];

  constructor(options: ExpoAttachmentCacheOptions = {}) {
    this.nonce = options.nonce ?? nextNonce;
    this.now = options.now ?? Date.now;
  }

  async write(
    attachmentId: AttachmentId,
    name: string,
    contentBase64: string,
  ): Promise<CachedAttachment> {
    if (!isPlainName(name)) {
      throw new Error('The attachment name leaves its cache folder');
    }
    this.removeExpiredOpens();
    const folder = new Directory(this.root, attachmentId, this.nonce());
    folder.create({ intermediates: true });
    const open: OpenFolder = { folder, openedAt: this.now() };
    this.opens.push(open);
    const remove = (): void => {
      this.opens = this.opens.filter((candidate) => candidate !== open);
      deleteQuietly(folder);
    };
    try {
      return { uri: await writeThenMove(folder, name, contentBase64), remove };
    } catch (error) {
      remove();
      throw error;
    }
  }

  sweep(): Promise<void> {
    this.opens = [];
    if (this.root.exists) {
      deleteQuietly(this.root);
    }
    return Promise.resolve();
  }

  private removeExpiredOpens(): void {
    const cutoff = this.now() - OPEN_MAX_AGE_MS;
    const expired = this.opens.filter((open) => open.openedAt < cutoff);
    this.opens = this.opens.filter((open) => open.openedAt >= cutoff);
    expired.forEach((open) => {
      deleteQuietly(open.folder);
    });
  }
}
