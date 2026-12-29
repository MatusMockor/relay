import type { MailClient } from '@relay/client';
import { queryKeys, useClient } from '@relay/client/react';
import type { AccountId, Draft } from '@relay/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { showToast } from '../../state/toast-store';
import { setUi, useUiStore } from '../../state/ui-store';
import { isInEditor, isLeavingEditor } from '../../state/unsaved-work';
import { createDraftOpening, LEAVING } from './draft-opening';
import { askToRestore } from './recovery/recovered-store';
import { isUncertainDraft } from './returned-sends';
import { selectFolder, selectScope } from './navigation';
import { settleReturned } from './returned-store';

export interface DraftOpener {
  readonly openDraft: (draft: Draft) => void;
  readonly openDrafts: (accountIds: readonly AccountId[]) => void;
}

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
    const opening = createDraftOpening(client, queryClient);
    const isOfDraft = (draft: Draft) => (send: { readonly draftId: string | null }) =>
      send.draftId === draft.id;
    const openCurrent = (draft: Draft) => {
      void opening.request(async (isWanted) => {
        const current = await currentOf(client, draft);
        if (!isWanted()) {
          return;
        }
        if (current === undefined) {
          settleReturned(isOfDraft(draft));
          void queryClient.invalidateQueries({ queryKey: queryKeys.drafts() });
          showToast('Koncept už neexistuje, bol odoslaný alebo zmazaný');
          return;
        }
        await opening.show(isWanted, current);
      });
    };
    return {
      openDraft: (draft) => {
        if (isInEditor(draft.id)) {
          settleReturned(isOfDraft(draft));
          return;
        }
        if (isLeavingEditor(draft.id)) {
          showToast(LEAVING);
          return;
        }
        if (isUncertainDraft(draft.id)) {
          askToRestore({
            subject: draft.subject,
            open: () => {
              openCurrent(draft);
            },
          });
          return;
        }
        openCurrent(draft);
      },
      openDrafts: (accountIds) => {
        void opening.request((isWanted) =>
          opening.saveThen(isWanted, () => {
            closeComposer();
            if (outsideScope(accountIds)) {
              selectScope('all');
            }
            selectFolder({ kind: 'view', view: 'drafts' });
          }),
        );
      },
    };
  }, [client, queryClient]);
};
