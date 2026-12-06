import { type NodeAttachmentFiles, nodeAttachmentFiles } from '@relay/mobile-core/testing';

export interface NodeFileGlue {
  readonly target: object;
  readonly files: NodeAttachmentFiles;
}

const isArrayBuffer = (value: unknown): value is ArrayBuffer =>
  Object.prototype.toString.call(value) === '[object ArrayBuffer]';

const text = (value: unknown): string => (typeof value === 'string' ? value : '');

const count = (value: unknown): number => (typeof value === 'number' ? value : -1);

export const nodeFileGlue = (root: string): NodeFileGlue => {
  const files = nodeAttachmentFiles(root);
  const append = (relative: unknown, buffer: unknown, offset: unknown, length: unknown) =>
    isArrayBuffer(buffer) &&
    count(offset) >= 0 &&
    count(length) >= 0 &&
    files.append(text(relative), new Uint8Array(buffer, count(offset), count(length)));
  const target = {
    __relayAttachmentDirectory: () => files.root,
    __relayFileCreate: (relative: unknown) => files.create(text(relative)),
    __relayFileAppend: append,
    __relayFileMove: (from: unknown, to: unknown) => files.move(text(from), text(to)),
    __relayFileRemove: (relative: unknown) => files.remove(text(relative)),
    __relayFileList: () => JSON.stringify(files.list()),
  };
  return { target, files };
};
