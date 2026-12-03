import { queryKeys, useUserSettings } from '@relay/client/react';
import {
  type LabelId,
  type NotificationException,
  type NotificationExceptionMode,
  type NotificationExceptionTarget,
  notificationExceptionId,
  type UserSettings,
} from '@relay/shared';
import { useIsMutating, useQueryClient } from '@tanstack/react-query';
import { SETTINGS_MUTATION_KEY, useUpdateSettings } from '../use-update-settings';

type Saved = () => void;

export interface NotificationExceptions {
  readonly items: readonly NotificationException[];
  readonly loaded: boolean;
  readonly writable: boolean;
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
  const saving = useIsMutating({ mutationKey: SETTINGS_MUTATION_KEY }) > 0;
  const items = settings.data?.notificationExceptions ?? [];
  const confirmed = (): readonly NotificationException[] | null => {
    if (queryClient.isMutating({ mutationKey: SETTINGS_MUTATION_KEY }) > 0) {
      return null;
    }
    return (
      queryClient.getQueryData<UserSettings>(queryKeys.settings())?.notificationExceptions ?? null
    );
  };
  const change = (
    edit: (current: readonly NotificationException[]) => NotificationException[] | null,
    onSaved?: Saved,
  ) => {
    const current = confirmed();
    const next = current === null ? null : edit(current);
    if (next === null) {
      return;
    }
    update.mutate({ notificationExceptions: next }, { onSuccess: onSaved });
  };
  const put = (
    target: NotificationExceptionTarget,
    mode: NotificationExceptionMode,
    onSaved?: Saved,
  ) => {
    change(
      (current) => upsert(current, { id: notificationExceptionId(target), target, mode }),
      onSaved,
    );
  };
  const remove = (id: string) => {
    change((current) => current.filter((item) => item.id !== id));
  };
  const setFolderMuted = (labelId: LabelId, muted: boolean) => {
    if (muted) {
      put({ kind: 'folder', labelId }, 'never');
      return;
    }
    change((current) =>
      isMuted(current, labelId) ? current.filter((item) => item.id !== folderId(labelId)) : null,
    );
  };
  return {
    items,
    loaded: settings.data !== undefined,
    writable: settings.data !== undefined && !saving,
    put,
    remove,
    folderMuted: (labelId) => isMuted(items, labelId),
    setFolderMuted,
  };
};
