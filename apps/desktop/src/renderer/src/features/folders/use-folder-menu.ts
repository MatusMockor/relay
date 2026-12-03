import type { AnchorRect } from '@relay/ui';
import type { MouseEvent } from 'react';
import type { Folder } from '../../state/folders';
import { useUiStore } from '../../state/ui-store';
import { useContextMenu } from '../context-menu/use-context-menu';
import { useNotificationExceptions } from '../settings/notifications/use-notification-exceptions';
import { type FolderEdit, type FolderTarget, setFolderEdit } from './edit/folder-edit-store';
import { type FolderMute, folderMenuItems } from './folder-menu-items';
import { useMarkFolderRead } from './use-mark-folder-read';

const pointOf = (event: MouseEvent): AnchorRect => ({
  left: event.clientX,
  right: event.clientX,
  top: event.clientY,
  bottom: event.clientY,
});

const editsOf = (
  target: FolderTarget,
  anchor: AnchorRect,
): Readonly<Record<string, FolderEdit>> => ({
  create: { kind: 'create', accountId: target.mailbox.accountId, parent: target },
  rename: { kind: 'rename', target },
  move: { kind: 'move', target, anchor },
  delete: { kind: 'delete', target },
});

export type ShowFolderMenu = (
  event: MouseEvent,
  folder: Folder,
  target: FolderTarget | null,
) => void;

export const useFolderMenu = (): ShowFolderMenu => {
  const showMenu = useContextMenu();
  const markRead = useMarkFolderRead();
  const exceptions = useNotificationExceptions();
  const muteOf = (folder: Folder): FolderMute => {
    if (folder.kind !== 'label' || !exceptions.loaded) {
      return null;
    }
    if (!exceptions.writable) {
      return 'saving';
    }
    return exceptions.folderMuted(folder.labelId) ? 'muted' : 'audible';
  };
  return (event, folder, target) => {
    const anchor = pointOf(event);
    const { scope } = useUiStore.getState();
    const mute = muteOf(folder);
    void showMenu(event, folderMenuItems(target, mute)).then((id) => {
      if (id === 'mark-all-read') {
        void markRead(folder, scope);
        return;
      }
      if (id === 'toggle-mute' && folder.kind === 'label' && mute !== 'saving') {
        exceptions.setFolderMuted(folder.labelId, mute !== 'muted');
        return;
      }
      if (id === null || target === null) {
        return;
      }
      const edit = editsOf(target, anchor)[id];
      if (edit !== undefined) {
        setFolderEdit(edit);
      }
    });
  };
};
