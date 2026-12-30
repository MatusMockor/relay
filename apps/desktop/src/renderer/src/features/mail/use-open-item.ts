import { describeError } from '@relay/client';
import { queryKeys, useClient } from '@relay/client/react';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { guardSession } from '../../session/session-guard';
import { showToast } from '../../state/toast-store';
import type { ListItem } from './list-items';
import { useMailCommands } from './MailActionsProvider';
import { openConversation, openThread } from './navigation';
import { useOpenDraft } from './use-open-draft';

export const useOpenItem = () => {
  const actions = useMailCommands();
  const client = useClient();
  const queryClient = useQueryClient();
  const { openDraft } = useOpenDraft();
  return useCallback(
    (item: ListItem | null) => {
      if (item === null) {
        return;
      }
      if (item.kind === 'thread') {
        openThread(item.thread.id);
        actions.thread.markRead(item.thread);
        return;
      }
      if (item.kind === 'conversation') {
        openConversation(item.conversation.id);
        return;
      }
      const draft = item.draft;
      if (draft === null) {
        return;
      }
      if (item.kind === 'draft') {
        openDraft(draft);
        return;
      }
      const sameSession = guardSession(client);
      void client.cancelScheduled(item.scheduled.id).then(
        () => {
          if (!sameSession()) {
            return;
          }
          void queryClient.invalidateQueries({ queryKey: queryKeys.scheduled() });
          showToast('Odoslanie pozastavené, správa je zatiaľ v Konceptoch');
          openDraft(draft);
        },
        (error: unknown) => {
          showToast(`Odoslanie sa nepodarilo pozastaviť: ${describeError(error)}`);
        },
      );
    },
    [actions, client, openDraft, queryClient],
  );
};
