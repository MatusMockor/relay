import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import type { AttachmentFiles } from '@relay/mobile-core';
import type { NodeAttachmentFiles } from '@relay/mobile-core/testing';
import { nativeAttachmentFiles } from '../../src/core/native-attachment-files';
import { nodeFileGlue } from './node-file-glue';

export interface CachedFiles {
  readonly files: AttachmentFiles;
  readonly stand: NodeAttachmentFiles;
  readonly root: string;
  filesUnderRoot(): string[];
  remove(): void;
}

const filesUnder = (root: string, directory: string = root): string[] =>
  readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? filesUnder(root, path) : [relative(root, path)];
  });

export const cachedFiles = (): CachedFiles => {
  const base = mkdtempSync(join(tmpdir(), 'relay-native-attachments-'));
  const glue = nodeFileGlue(join(base, 'attachments'));
  const files = nativeAttachmentFiles(glue.target);
  expect(files).not.toBeNull();
  return {
    files: files ?? glue.files,
    stand: glue.files,
    root: glue.files.root,
    filesUnderRoot: () => filesUnder(glue.files.root).sort(),
    remove: () => {
      rmSync(base, { recursive: true, force: true });
    },
  };
};
