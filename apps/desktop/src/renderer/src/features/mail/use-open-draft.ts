import type { Draft } from '@relay/shared';
import { useCallback } from 'react';
import { composeOverlay } from '../../state/compose-overlay';
import { setUi } from '../../state/ui-store';
import { useMailCommands } from './MailActionsProvider';

export type OpenDraft = (draft: Draft) => void;

const isSimpleReply = ({ to, cc, bcc, attachments }: Draft): boolean =>
  to.length <= 1 && cc.length === 0 && bcc.length === 0 && attachments.length === 0;

export const useOpenDraft = (): OpenDraft => {
  const actions = useMailCommands();
  return useCallback(
    (draft) => {
      if (draft.inReplyToThreadId !== null && isSimpleReply(draft)) {
        actions.compose.startReply(draft.inReplyToThreadId, draft.accountId, draft.body);
        setUi((state) => ({
          reply: state.reply === null ? null : { ...state.reply, draftId: draft.id },
        }));
        return;
      }
      setUi({
        overlay: composeOverlay({
          draftId: draft.id,
          to: draft.to,
          cc: draft.cc,
          bcc: draft.bcc,
          subject: draft.subject,
          body: draft.body,
          accountId: draft.accountId,
          inReplyToThreadId: draft.inReplyToThreadId ?? undefined,
          inReplyToMessageId: draft.inReplyToMessageId ?? undefined,
        }),
      });
    },
    [actions],
  );
};
