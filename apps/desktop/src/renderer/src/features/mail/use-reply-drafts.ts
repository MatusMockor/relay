import { queryKeys, useClient } from '@relay/client/react';
import type { AccountId, Draft, MailAccount, ThreadDetail, ThreadId } from '@relay/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { holdUntilDone } from '../../state/hold-until-done';
import { showToast } from '../../state/toast-store';
import { type ReplyState, setUi, useUiStore } from '../../state/ui-store';
import { writtenText } from '../../state/unsaved-text';
import { isLeavingEditor } from '../../state/unsaved-work';
import { openThread } from './navigation';
import { refreshDrafts } from './refresh-drafts';
import { replyContent } from './reply-content';
import { replyWriter } from './reply-writer';
import { isUncertainDraft } from './returned-sends';
import { isSimpleReply, restoredReply, showDraft } from './show-draft';
import { useOpenDraft } from './use-open-draft';

export const useReplyDrafts = () => {
  const client = useClient();
  const queryClient = useQueryClient();
  const { openDraft } = useOpenDraft();
  const leaving = useRef(new Map<ThreadId, ReplyState>());
  const startReply = (threadId: ThreadId, accountId: AccountId, text?: string) => {
    const { reply } = useUiStore.getState();
    openThread(threadId);
    if (reply?.threadId === threadId) {
      setUi({ reply: { ...reply, text: text ?? reply.text } });
      return;
    }
    const left = leaving.current.get(threadId);
    if (left !== undefined) {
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
    if (draft !== undefined && !uncertain && isSimpleReply(draft)) {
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
  const saveReplyDraft = async (
    detail: ThreadDetail,
    account: MailAccount,
    accounts: readonly MailAccount[],
  ) => {
    const reply = useUiStore.getState().reply;
    setUi({ reply: null });
    if (reply === null) {
      return;
    }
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
      const open = useUiStore.getState().reply;
      if (open === null || open.writer === writer) {
        release();
      }
      setUi((state) =>
        state.reply === null
          ? {
              reply: left,
              openThreadId: state.openThreadId ?? threadId,
              openConversationId: null,
            }
          : {},
      );
      throw error;
    }
    if (leaving.current.get(threadId) === left) {
      supersedeSave(threadId);
    }
    refreshDrafts(queryClient);
    showToast('Koncept uložený');
  };
  return { startReply, saveReplyDraft, supersedeSave };
};
