import { describeError, type MailClient } from '@relay/client';
import { queryKeys } from '@relay/client/react';
import type { Draft } from '@relay/shared';
import type { QueryClient } from '@tanstack/react-query';
import { guardSession } from '../../session/session-guard';
import { showToast } from '../../state/toast-store';
import { type UiState, useUiStore } from '../../state/ui-store';
import { isInEditor, isLeavingEditor, saveEditors } from '../../state/unsaved-work';
import { showDraft } from './show-draft';

export type IsWanted = () => boolean;

export interface DraftOpening {
  readonly request: (open: (isWanted: IsWanted) => Promise<void>) => Promise<void>;
  readonly saveThen: (isWanted: IsWanted, open: () => void) => Promise<void>;
  readonly show: (isWanted: IsWanted, draft: Draft) => Promise<void>;
}

export const LEAVING = 'Tento koncept sa práve ukladá alebo odosiela';

let latest = 0;

const composedIn = ({ overlay }: UiState) => (overlay?.kind === 'compose' ? overlay.init : null);

const opensEditor = (state: UiState, previous: UiState): boolean => {
  const init = composedIn(state);
  return (
    (init !== null && init !== composedIn(previous)) ||
    (state.reply !== null && state.reply.threadId !== previous.reply?.threadId)
  );
};

export const createDraftOpening = (client: MailClient, queryClient: QueryClient): DraftOpening => {
  const sameSession = guardSession(client);
  const saveThen: DraftOpening['saveThen'] = async (isWanted, open) => {
    const saved = await saveEditors();
    if (!isWanted()) {
      return;
    }
    if (saved) {
      void queryClient.invalidateQueries({ queryKey: queryKeys.drafts() });
      showToast('Rozpísaný text je v Konceptoch');
    }
    open();
  };
  return {
    saveThen,
    request: async (open) => {
      latest += 1;
      const request = latest;
      let otherOpened = false;
      const stopWatching = useUiStore.subscribe((state, previous) => {
        otherOpened ||= opensEditor(state, previous);
      });
      try {
        await open(() => sameSession() && request === latest && !otherOpened);
      } catch (error) {
        showToast(`Rozpísaný text sa nepodarilo uložiť: ${describeError(error)}`);
      } finally {
        stopWatching();
      }
    },
    show: (isWanted, draft) =>
      saveThen(isWanted, () => {
        if (isInEditor(draft.id)) {
          return;
        }
        if (isLeavingEditor(draft.id)) {
          showToast(LEAVING);
          return;
        }
        showDraft(draft);
      }),
  };
};
