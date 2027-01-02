import type { MailClient } from '@relay/client';
import { findKnownThread, queryKeys, useClient } from '@relay/client/react';
import type { ThreadId } from '@relay/shared';
import { type QueryClient, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useAppContext } from '../../data/hooks/services-context';
import { type OverlayState, useUiStore } from '../../state/ui-store';
import { openNotifiedConversation } from './open-notified-conversation';
import { openThreadAt, relocateOpenedThread } from './place-thread';
import { placementOf, type ThreadPlacement } from './thread-placement';

const CLOSABLE_OVERLAYS: ReadonlySet<OverlayState['kind']> = new Set([
  'palette',
  'shortcuts',
  'settings',
  'remind',
  'accounts',
]);

export const closesOnThreadOpen = (overlay: OverlayState | null): boolean => {
  if (overlay === null || !CLOSABLE_OVERLAYS.has(overlay.kind)) {
    return false;
  }
  return overlay.kind !== 'settings' || !overlay.adding;
};

const relocateOnceLoaded = (
  queryClient: QueryClient,
  client: MailClient,
  threadId: ThreadId,
  fallback: ThreadPlacement,
  tag: symbol,
): void => {
  queryClient
    .fetchQuery({ queryKey: queryKeys.thread(threadId), queryFn: () => client.getThread(threadId) })
    .then(
      (detail) => {
        relocateOpenedThread(tag, placementOf(detail.thread, fallback.scope));
      },
      () => {
        relocateOpenedThread(tag, fallback);
      },
    );
};

export const useNotificationNavigation = (): void => {
  const { platform } = useAppContext();
  const client = useClient();
  const queryClient = useQueryClient();
  useEffect(
    () =>
      platform.subscribeToNotificationOpens((target) => {
        const { overlay, scope } = useUiStore.getState();
        const extra = closesOnThreadOpen(overlay) ? { overlay: null } : {};
        if ('conversationId' in target) {
          openNotifiedConversation(target, extra);
          return;
        }
        const { threadId } = target;
        const known = findKnownThread(queryClient, threadId);
        const placement = placementOf(known, scope);
        if (known !== null) {
          openThreadAt(threadId, placement, extra);
          return;
        }
        const tag = Symbol(threadId);
        openThreadAt(threadId, placement, extra, tag);
        relocateOnceLoaded(queryClient, client, threadId, placement, tag);
      }),
    [platform, client, queryClient],
  );
};
