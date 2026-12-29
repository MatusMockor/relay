import { describeError, type MailClient } from '@relay/client';
import { queryKeys, useClient } from '@relay/client/react';
import type { AccountId, Draft } from '@relay/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { guardSession } from '../../session/session-guard';
import { showToast } from '../../state/toast-store';
import { setUi, useUiStore } from '../../state/ui-store';
import { saveEditors } from '../../state/unsaved-work';
import { selectFolder, selectScope } from './navigation';
import { settleReturned } from './returned-store';
import { showDraft } from './show-draft';

export interface DraftOpener {
  readonly openDraft: (draft: Draft) => void;
  readonly openDrafts: (accountIds: readonly AccountId[]) => void;
}

let latest = 0;

const isBeingEdited = ({ id }: Draft): boolean => {
  const { reply, overlay } = useUiStore.getState();
  return reply?.draftId === id || (overlay?.kind === 'compose' && overlay.init.draftId === id);
};

const currentOf = (client: MailClient, draft: Draft): Promise<Draft | undefined> =>
  client.listDrafts().then(
    (drafts) => drafts.find(({ id }) => id === draft.id),
    () => draft,
  );

const outsideScope = (accountIds: readonly AccountId[]): boolean => {
  const { scope } = useUiStore.getState();
  return scope !== 'all' && accountIds.some((id) => id !== scope);
};

const closeComposer = (): void => {
  setUi(({ overlay }) => (overlay?.kind === 'compose' ? { overlay: null } : {}));
};

export const useOpenDraft = (): DraftOpener => {
  const client = useClient();
  const queryClient = useQueryClient();
  return useMemo(() => {
    const sameSession = guardSession(client);
    const startRequest = (): (() => boolean) => {
      latest += 1;
      const request = latest;
      return () => sameSession() && request === latest;
    };
    const saveThen = async (isLatest: () => boolean, open: () => void): Promise<void> => {
      const saved = await saveEditors();
      if (!isLatest()) {
        return;
      }
      if (saved) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.drafts() });
        showToast('Rozpísaný text je v Konceptoch');
      }
      open();
    };
    const report = (error: unknown) => {
      showToast(`Rozpísaný text sa nepodarilo uložiť: ${describeError(error)}`);
    };
    const openCurrent = async (draft: Draft): Promise<void> => {
      const isLatest = startRequest();
      const current = await currentOf(client, draft);
      if (!isLatest()) {
        return;
      }
      if (current === undefined) {
        settleReturned((send) => send.draftId === draft.id);
        void queryClient.invalidateQueries({ queryKey: queryKeys.drafts() });
        showToast('Koncept už neexistuje, bol odoslaný alebo zmazaný');
        return;
      }
      await saveThen(isLatest, () => {
        showDraft(current);
      });
    };
    return {
      openDraft: (draft) => {
        if (isBeingEdited(draft)) {
          settleReturned((send) => send.draftId === draft.id);
          return;
        }
        void openCurrent(draft).catch(report);
      },
      openDrafts: (accountIds) => {
        void saveThen(startRequest(), () => {
          closeComposer();
          if (outsideScope(accountIds)) {
            selectScope('all');
          }
          selectFolder({ kind: 'view', view: 'drafts' });
        }).catch(report);
      },
    };
  }, [client, queryClient]);
};
