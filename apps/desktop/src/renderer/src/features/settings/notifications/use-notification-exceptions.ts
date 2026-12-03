import { queryKeys, useUserSettings } from '@relay/client/react';
import {
  type LabelId,
  type NotificationException,
  type NotificationExceptionMode,
  type NotificationExceptionTarget,
  notificationExceptionId,
  type UserSettings,
} from '@relay/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useUpdateSettings } from '../use-update-settings';

type Saved = () => void;

export interface NotificationExceptions {
  readonly items: readonly NotificationException[];
  readonly loaded: boolean;
  readonly put: (
    target: NotificationExceptionTarget,
    mode: NotificationExceptionMode,
    onSaved?: Saved,
  ) => void;
  readonly remove: (id: string) => void;
  readonly folderMuted: (labelId: LabelId) => boolean;
  readonly setFolderMuted: (labelId: LabelId, muted: boolean) => void;
}

const folderId = (labelId: LabelId): string => notificationExceptionId({ kind: 'folder', labelId });

const isMuted = (items: readonly NotificationException[], labelId: LabelId): boolean =>
  items.some((item) => item.id === folderId(labelId) && item.mode === 'never');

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
  const queryClient = useQueryClient();
  const update = useUpdateSettings();
  const items = settings.data?.notificationExceptions ?? [];
  const current = (): readonly NotificationException[] =>
    queryClient.getQueryData<UserSettings>(queryKeys.settings())?.notificationExceptions ?? items;
  const save = (next: readonly NotificationException[], onSaved?: Saved) => {
    update.mutate({ notificationExceptions: [...next] }, { onSuccess: onSaved });
  };
  const put = (
    target: NotificationExceptionTarget,
    mode: NotificationExceptionMode,
    onSaved?: Saved,
  ) => {
    save(upsert(current(), { id: notificationExceptionId(target), target, mode }), onSaved);
  };
  const remove = (id: string) => {
    save(current().filter((item) => item.id !== id));
  };
  const setFolderMuted = (labelId: LabelId, muted: boolean) => {
    if (muted) {
      put({ kind: 'folder', labelId }, 'never');
      return;
    }
    if (isMuted(current(), labelId)) {
      remove(folderId(labelId));
    }
  };
  return {
    items,
    loaded: settings.data !== undefined,
    put,
    remove,
    folderMuted: (labelId) => isMuted(items, labelId),
    setFolderMuted,
  };
};
