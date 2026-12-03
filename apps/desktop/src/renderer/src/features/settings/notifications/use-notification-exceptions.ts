import { useUserSettings } from '@relay/client/react';
import {
  type LabelId,
  type NotificationException,
  type NotificationExceptionMode,
  type NotificationExceptionTarget,
  notificationExceptionId,
} from '@relay/shared';
import { useUpdateSettings } from '../use-update-settings';

export interface NotificationExceptions {
  readonly items: readonly NotificationException[];
  readonly loaded: boolean;
  readonly put: (target: NotificationExceptionTarget, mode: NotificationExceptionMode) => void;
  readonly remove: (id: string) => void;
  readonly folderMuted: (labelId: LabelId) => boolean;
  readonly toggleFolderMute: (labelId: LabelId) => void;
}

const upsert = (
  items: readonly NotificationException[],
  next: NotificationException,
): NotificationException[] => {
  if (!items.some((item) => item.id === next.id)) {
    return [...items, next];
  }
  return items.map((item) => (item.id === next.id ? next : item));
};

export const useNotificationExceptions = (): NotificationExceptions => {
  const settings = useUserSettings();
  const update = useUpdateSettings();
  const items = settings.data?.notificationExceptions ?? [];
  const save = (next: readonly NotificationException[]) => {
    update.mutate({ notificationExceptions: [...next] });
  };
  const put = (target: NotificationExceptionTarget, mode: NotificationExceptionMode) => {
    save(upsert(items, { id: notificationExceptionId(target), target, mode }));
  };
  const remove = (id: string) => {
    save(items.filter((item) => item.id !== id));
  };
  const folderMuted = (labelId: LabelId) =>
    items.some(
      (item) =>
        item.id === notificationExceptionId({ kind: 'folder', labelId }) && item.mode === 'never',
    );
  const toggleFolderMute = (labelId: LabelId) => {
    const target: NotificationExceptionTarget = { kind: 'folder', labelId };
    if (folderMuted(labelId)) {
      remove(notificationExceptionId(target));
      return;
    }
    put(target, 'never');
  };
  return { items, loaded: settings.data !== undefined, put, remove, folderMuted, toggleFolderMute };
};
