import { isDiscordWebOrigin } from '@relay/shared/ipc';

export interface DiscordPermissionQuery {
  readonly permission: string;
  readonly requestingUrl: string;
  readonly embeddingOrigin?: string | undefined;
  readonly notificationsEnabled: boolean;
}

export interface DiscordPermissionSession {
  setPermissionRequestHandler(
    handler: (
      contents: unknown,
      permission: string,
      callback: (granted: boolean) => void,
      details: { readonly requestingUrl: string },
    ) => void,
  ): void;
  setPermissionCheckHandler(
    handler: (
      contents: unknown,
      permission: string,
      requestingOrigin: string,
      details: { readonly embeddingOrigin?: string },
    ) => boolean,
  ): void;
}

export const allowsDiscordPermission = (query: DiscordPermissionQuery): boolean => {
  if (!isDiscordWebOrigin(query.requestingUrl)) {
    return false;
  }
  if (query.embeddingOrigin !== undefined && !isDiscordWebOrigin(query.embeddingOrigin)) {
    return false;
  }
  if (query.permission === 'clipboard-sanitized-write') {
    return true;
  }
  return query.permission === 'notifications' && query.notificationsEnabled;
};

export const guardDiscordPermissions = (
  session: DiscordPermissionSession,
  notificationsEnabled: () => boolean,
): void => {
  session.setPermissionRequestHandler((_contents, permission, callback, details) => {
    callback(
      allowsDiscordPermission({
        permission,
        requestingUrl: details.requestingUrl,
        notificationsEnabled: notificationsEnabled(),
      }),
    );
  });
  session.setPermissionCheckHandler((_contents, permission, requestingOrigin, details) =>
    allowsDiscordPermission({
      permission,
      requestingUrl: requestingOrigin,
      embeddingOrigin: details.embeddingOrigin,
      notificationsEnabled: notificationsEnabled(),
    }),
  );
};
