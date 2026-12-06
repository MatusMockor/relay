export interface AttachmentFolderEntry {
  readonly name: string;
  readonly modifiedAt: number;
}

export interface AttachmentFiles {
  readonly root: string;
  create(relative: string): boolean;
  append(relative: string, bytes: Uint8Array): boolean;
  move(from: string, to: string): boolean;
  remove(relative: string): boolean;
  list(): readonly AttachmentFolderEntry[];
}
