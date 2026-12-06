import {
  closeSync,
  constants,
  linkSync,
  lstatSync,
  mkdirSync,
  openSync,
  readdirSync,
  rmSync,
  statSync,
  writeSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import type { AttachmentFiles, AttachmentFolderEntry } from '../../src/files/attachment-files';

export interface AppendRecord {
  readonly relative: string;
  readonly byteOffset: number;
  readonly byteLength: number;
  readonly bufferLength: number;
}

export interface AttachmentFileHooks {
  failAppend?: (index: number) => boolean;
  afterAppend?: (index: number) => void;
}

export interface NodeAttachmentFiles extends AttachmentFiles {
  readonly appends: AppendRecord[];
  readonly hooks: AttachmentFileHooks;
}

const isSymlink = (path: string): boolean => {
  try {
    return lstatSync(path).isSymbolicLink();
  } catch {
    return false;
  }
};

const segmentsOf = (relative: string): string[] | null => {
  if (relative === '' || relative.startsWith('/') || relative.includes('\0')) {
    return null;
  }
  const segments = relative.split('/');
  const plain = segments.every((segment) => segment !== '' && segment !== '.' && segment !== '..');
  return plain ? segments : null;
};

const insideRoot = (root: string, relative: string): string | null => {
  const segments = segmentsOf(relative);
  if (segments === null) {
    return null;
  }
  let current = root;
  for (const segment of segments) {
    current = join(current, segment);
    if (isSymlink(current)) {
      return null;
    }
  }
  return current;
};

const attempt = (work: () => void): boolean => {
  try {
    work();
    return true;
  } catch {
    return false;
  }
};

const writeAll = (path: string, bytes: Uint8Array): void => {
  const descriptor = openSync(path, constants.O_WRONLY | constants.O_APPEND | constants.O_NOFOLLOW);
  try {
    const view = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let written = 0;
    while (written < view.byteLength) {
      written += writeSync(descriptor, view, written);
    }
  } finally {
    closeSync(descriptor);
  }
};

const folders = (root: string): AttachmentFolderEntry[] =>
  readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => ({ name: entry.name, modifiedAt: statSync(join(root, entry.name)).mtimeMs }));

export const nodeAttachmentFiles = (root: string): NodeAttachmentFiles => {
  mkdirSync(root, { recursive: true });
  const appends: AppendRecord[] = [];
  const hooks: AttachmentFileHooks = {};
  const within = (relative: string, work: (path: string) => void): boolean => {
    const path = insideRoot(root, relative);
    return (
      path !== null &&
      attempt(() => {
        work(path);
      })
    );
  };
  return {
    root,
    appends,
    hooks,
    create: (relative) =>
      within(relative, (path) => {
        mkdirSync(dirname(path), { recursive: true });
        closeSync(openSync(path, constants.O_CREAT | constants.O_EXCL | constants.O_WRONLY));
      }),
    append: (relative, bytes) => {
      const index = appends.length;
      appends.push({
        relative,
        byteOffset: bytes.byteOffset,
        byteLength: bytes.byteLength,
        bufferLength: bytes.buffer.byteLength,
      });
      if (hooks.failAppend?.(index) === true) {
        return false;
      }
      const written = within(relative, (path) => {
        writeAll(path, bytes);
      });
      hooks.afterAppend?.(index);
      return written;
    },
    move: (from, to) => {
      const target = insideRoot(root, to);
      return (
        target !== null &&
        within(from, (path) => {
          linkSync(path, target);
          rmSync(path);
        })
      );
    },
    remove: (relative) =>
      within(relative, (path) => {
        rmSync(path, { recursive: true });
      }),
    list: () => {
      try {
        return folders(root);
      } catch {
        return [];
      }
    },
  };
};
