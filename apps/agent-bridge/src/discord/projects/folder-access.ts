import { commonParentOf } from '@relay/agent-launch';
import type { PickerState } from '../picker/picker-state';
import type { FolderBrowser, FolderListing } from './folder-browser';

const isLocalMachine = ({ catalog, choice }: PickerState): boolean =>
  catalog.machines.some(
    ({ environmentId, isLocal }) => isLocal && environmentId === choice.environmentId,
  );

export const knownParentOf = ({ catalog: { projects } }: PickerState): string | null =>
  commonParentOf(
    (projects ?? [])
      .filter(({ isScratch }) => !isScratch)
      .flatMap(({ workspaceRoot }) => workspaceRoot ?? []),
  );

export class FolderAccess {
  constructor(private readonly folders: FolderBrowser | null) {}

  canBrowse(picker: PickerState): boolean {
    return this.folders !== null && isLocalMachine(picker);
  }

  async open(path: string | null): Promise<FolderListing | null> {
    return (await this.folders?.open(path)) ?? null;
  }

  async openStart(picker: PickerState): Promise<FolderListing | null> {
    return (await this.open(knownParentOf(picker))) ?? (await this.open(null));
  }

  async allowedPath(picker: PickerState, path: string): Promise<string | null> {
    if (!this.canBrowse(picker)) {
      return path;
    }
    const listing = await this.open(path);
    return listing === null || listing.parent === null ? null : listing.path;
  }
}
