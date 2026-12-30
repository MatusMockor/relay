import { queryKeys, useClient } from '@relay/client/react';
import type { Draft, RecoveryCopy } from '@relay/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useAppContext } from '../../../data/hooks/services-context';
import { showToast } from '../../../state/toast-store';
import { createDraftOpening } from '../draft-opening';
import { settleReturned } from '../returned-store';
import { droppedRecipients, isSubjectTooLong } from './draft-of-copy';
import { forgetRecovered, settleRecovered } from './recovered-store';
import { restoreCopy } from './restore-copy';

const restoredNoteOf = ({ content }: RecoveryCopy, draft: Draft): string => {
  const dropped = droppedRecipients(content);
  const notes = [
    ...(dropped.length > 0 ? [`Tieto adresy zadaj znova. ${dropped.join(' ')}`] : []),
    ...(isSubjectTooLong(content)
      ? ['Predmet bol pridlhý, celý je na začiatku textu, skráť ho pred odoslaním.']
      : []),
    ...(content.attachments.length > draft.attachments.length
      ? ['Prílohy treba pridať znova.']
      : []),
  ];
  return notes.join(' ');
};

export const useOpenRecovered = (): ((copy: RecoveryCopy) => void) => {
  const client = useClient();
  const queryClient = useQueryClient();
  const { recoveryCopies } = useAppContext().platform;
  return useMemo(() => {
    const opening = createDraftOpening(client, queryClient);
    const restoreClaimed = async (copy: RecoveryCopy) => {
      try {
        return await restoreCopy(client, copy);
      } catch (error) {
        await recoveryCopies.release(copy.id).catch(() => undefined);
        throw error;
      }
    };
    return (copy) => {
      void opening.request(async (isWanted) => {
        const claim = await recoveryCopies.claim(copy.id);
        if (claim === 'busy') {
          showToast('Tento mail sa už otvára');
          return;
        }
        if (claim === 'gone') {
          forgetRecovered(copy.id);
          showToast('Tento mail už bol otvorený, pozri Koncepty');
          return;
        }
        const draft = await restoreClaimed(copy);
        await settleRecovered(recoveryCopies, copy.id);
        settleReturned((send) => send.id === copy.id);
        void queryClient.invalidateQueries({ queryKey: queryKeys.drafts() });
        if (draft === undefined) {
          showToast('Mail medzitým odišiel');
          return;
        }
        const note = restoredNoteOf(copy, draft);
        const lasting = droppedRecipients(copy.content).length > 0 ? { ms: null } : {};
        if (!isWanted()) {
          showToast(`Odložený text je v Konceptoch. ${note}`.trim(), lasting);
          return;
        }
        await opening.show(isWanted, draft);
        if (note !== '') {
          showToast(note, lasting);
        }
      });
    };
  }, [client, queryClient, recoveryCopies]);
};
