import { queryKeys, useClient } from '@relay/client/react';
import type { AccountId, Draft, MailAccount, ThreadDetail, ThreadId } from '@relay/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { useAppContext } from '../../data/hooks/services-context';
import { guardSession } from '../../session/session-guard';
import { holdUntilDone } from '../../state/hold-until-done';
import { showFailure, showToast } from '../../state/toast-store';
import { type ReplyState, setUi, useUiStore } from '../../state/ui-store';
import { writtenText } from '../../state/unsaved-text';
import { isLeavingEditor } from '../../state/unsaved-work';
import { areRepliesEnding } from './leaving-reply';
import { openThread } from './navigation';
import { keepCopy } from './recovery/keep-copy';
import { refreshDrafts } from './refresh-drafts';
import { replyContent } from './reply-content';
import { replyWriter } from './reply-writer';
import { isUncertainDraft } from './returned-sends';
import { isSimpleReply, restoredReply, showDraft } from './show-draft';
import { useOpenDraft } from './use-open-draft';

export interface LeftReply {
  readonly reply: ReplyState;
  readonly detail: ThreadDetail;
  readonly account: Pick<MailAccount, 'id'>;
  readonly accounts: readonly MailAccount[];
}

const UNKEPT = 'Rozpísanú odpoveď sa pri ukončení relácie nepodarilo uložiť';

const keepsWritten = (written: string, text: string | undefined): boolean =>
  text === undefined || written.trim() === '' || written.trim() === text.trim();

export const useReplyDrafts = () => {
  const client = useClient();
  const queryClient = useQueryClient();
  const { recoveryCopies } = useAppContext().platform;
  const sameSession = guardSession(client);
  const { openDraft } = useOpenDraft();
  const leaving = useRef(new Map<ThreadId, ReplyState>());
  const startReply = (threadId: ThreadId, accountId: AccountId, text?: string) => {
    const { reply } = useUiStore.getState();
    openThread(threadId);
    if (reply?.threadId === threadId) {
      return;
    }
    const left = leaving.current.get(threadId);
    if (left !== undefined && keepsWritten(left.text, text)) {
      setUi({ reply: { ...left, text: text ?? left.text } });
      return;
    }
    const draft = queryClient
      .getQueryData<Draft[]>(queryKeys.drafts())
      ?.find((item) => item.inReplyToThreadId === threadId && !isLeavingEditor(item.id));
    const uncertain = draft !== undefined && isUncertainDraft(draft.id);
    if (uncertain && text === undefined) {
      openDraft(draft);
      return;
    }
    if (draft !== undefined && text === undefined) {
      showDraft(draft);
      return;
    }
    if (
      draft !== undefined &&
      !uncertain &&
      isSimpleReply(draft) &&
      keepsWritten(draft.body, text)
    ) {
      setUi({ reply: { ...restoredReply(threadId, draft), text: text ?? draft.body } });
      return;
    }
    setUi({
      reply: { threadId, accountId, text: text ?? '', draftId: null, aiOpen: false, busy: false },
    });
  };
  const supersedeSave = (threadId: ThreadId) => {
    leaving.current.delete(threadId);
  };
  const saveReplyDraft = async ({ reply, detail, account, accounts }: LeftReply) => {
    const { threadId } = reply;
    const writer = replyWriter(client, queryClient, reply);
    const content = replyContent({ detail, account, accounts, ...reply });
    if (writer.isSaved(content)) {
      return;
    }
    if (reply.text.trim() === '') {
      supersedeSave(threadId);
      await writer.remove();
      refreshDrafts(queryClient);
      return;
    }
    const saving = writer.save(content);
    const release = holdUntilDone(writtenText(content), saving, writer);
    const left = { ...reply, writer, busy: false, aiOpen: false };
    leaving.current.set(threadId, left);
    try {
      await saving;
    } catch (error) {
      if (leaving.current.get(threadId) !== left) {
        release();
        return;
      }
      supersedeSave(threadId);
      if (areRepliesEnding() || !sameSession()) {
        if (await keepCopy(recoveryCopies, writtenText(content))) {
          release();
          return;
        }
        if (!sameSession()) {
          showFailure(UNKEPT);
          return;
        }
      }
      const open = useUiStore.getState().reply;
      if (open === null || open.writer === writer) {
        release();
      }
      setUi((state) =>
        state.reply === null
          ? {
              reply: left,
              openThreadId: threadId,
              openConversationId: null,
            }
          : {},
      );
      throw error;
    }
    if (leaving.current.get(threadId) === left) {
      supersedeSave(threadId);
    }
    if (!sameSession()) {
      return;
    }
    refreshDrafts(queryClient);
    showToast('Koncept uložený');
  };
  return { startReply, saveReplyDraft, supersedeSave };
};
