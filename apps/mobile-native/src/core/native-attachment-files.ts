import type { AttachmentFiles, AttachmentFolderEntry } from '@relay/mobile-core';
import { z } from 'zod';

const NativeFunctionSchema = z.custom<(...args: unknown[]) => unknown>(
  (value) => typeof value === 'function',
);

const FileGlueSchema = z.object({
  __relayAttachmentDirectory: NativeFunctionSchema,
  __relayFileCreate: NativeFunctionSchema,
  __relayFileAppend: NativeFunctionSchema,
  __relayFileMove: NativeFunctionSchema,
  __relayFileRemove: NativeFunctionSchema,
  __relayFileList: NativeFunctionSchema,
});
type FileGlue = z.infer<typeof FileGlueSchema>;

const RootSchema = z.string().min(1);
const FolderListSchema = z.array(z.object({ name: z.string().min(1), modifiedAt: z.number() }));

const succeeded = (call: () => unknown): boolean => {
  try {
    return call() === true;
  } catch {
    return false;
  }
};

const parsedJson = (text: unknown): unknown => {
  if (typeof text !== 'string') {
    return null;
  }
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

const folderList = (glue: FileGlue): AttachmentFolderEntry[] => {
  try {
    const parsed = FolderListSchema.safeParse(parsedJson(glue.__relayFileList()));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
};

const rootOf = (glue: FileGlue): string | null => {
  try {
    const parsed = RootSchema.safeParse(glue.__relayAttachmentDirectory());
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
};

const fileGlueOf = (target: object): FileGlue | null => {
  const glue = FileGlueSchema.safeParse(target);
  return glue.success ? glue.data : null;
};

export const nativeAttachmentFiles = (target: object = globalThis): AttachmentFiles | null => {
  const glue = fileGlueOf(target);
  const root = glue === null ? null : rootOf(glue);
  if (glue === null || root === null) {
    return null;
  }
  return {
    root,
    create: (relative) => succeeded(() => glue.__relayFileCreate(relative)),
    append: (relative, bytes) =>
      succeeded(() =>
        glue.__relayFileAppend(relative, bytes.buffer, bytes.byteOffset, bytes.byteLength),
      ),
    move: (from, to) => succeeded(() => glue.__relayFileMove(from, to)),
    remove: (relative) => succeeded(() => glue.__relayFileRemove(relative)),
    list: () => folderList(glue),
  };
};
