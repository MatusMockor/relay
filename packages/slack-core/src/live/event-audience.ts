import type { SocketEvent, SocketViewer } from './socket-frames';

const INSTALLATION_EVENTS: ReadonlySet<string> = new Set(['app_uninstalled', 'tokens_revoked']);

export const concernsViewer = (
  { event, workspaceId, viewers }: SocketEvent,
  viewer: SocketViewer,
): boolean => {
  if (INSTALLATION_EVENTS.has(event.type)) {
    return workspaceId === viewer.workspaceId;
  }
  return viewers.some(
    (authorized) =>
      authorized.memberId === viewer.memberId && authorized.workspaceId === viewer.workspaceId,
  );
};
