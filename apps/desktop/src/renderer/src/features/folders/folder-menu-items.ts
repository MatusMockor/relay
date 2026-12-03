import type { ContextMenuItem } from '@relay/shared';
import { FOLDER_COPY } from './edit/folder-copy';
import type { FolderTarget } from './edit/folder-edit-store';

export type FolderMute = 'muted' | 'audible' | null;

const entry = (id: string, label: string): ContextMenuItem => ({
  type: 'item',
  id,
  label,
  enabled: true,
});

const editItems = (target: FolderTarget): ContextMenuItem[] => [
  { type: 'separator' },
  entry('create', FOLDER_COPY[target.kind].newChild),
  entry('rename', 'Premenovať'),
  entry('move', 'Presunúť do…'),
  entry('delete', 'Zmazať'),
];

const muteItems = (mute: FolderMute): ContextMenuItem[] => {
  if (mute === null) {
    return [];
  }
  return [entry('toggle-mute', mute === 'muted' ? 'Zapnúť notifikácie' : 'Stlmiť notifikácie')];
};

export const folderMenuItems = (
  target: FolderTarget | null,
  mute: FolderMute = null,
): ContextMenuItem[] => [
  entry('mark-all-read', 'Označiť všetko ako prečítané'),
  ...muteItems(mute),
  ...(target === null ? [] : editItems(target)),
];
