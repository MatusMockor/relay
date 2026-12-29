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
import { isSimpleReply, restoredReply, showDraft } from './show-draft';

export const useReplyDrafts = () => {
  const client = useClient();
  const queryClient = useQueryClient();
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
    if (draft !== undefined && text === undefined) {
      showDraft(draft);
      return;
    }
    if (draft !== undefined && text !== undefined && isSimpleReply(draft)) {
      setUi({ reply: { ...restoredReply(threadId, draft), text } });
      return;
    }
    setUi({
      reply: { threadId, accountId, text: text ?? '', draftId: null, aiOpen: false, busy: false },
    });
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
    const writer = replyWriter(client, queryClient, reply);
    if (reply.text.trim() === '') {
      await writer.remove();
      refreshDrafts(queryClient);
      return;
    }
    const content = replyContent({ detail, account, accounts, ...reply });
    const saving = writer.save(content);
    const release = holdUntilDone(writtenText(content), saving, writer);
    const left = { ...reply, writer, busy: false, aiOpen: false };
    leaving.current.set(reply.threadId, left);
    try {
      await saving;
    } catch (error) {
      const open = useUiStore.getState().reply;
      if (open === null || open.writer === writer) {
        release();
      }
      setUi((state) =>
        state.reply === null
          ? {
              reply: left,
              openThreadId: state.openThreadId ?? reply.threadId,
              openConversationId: null,
            }
          : {},
      );
      throw error;
    } finally {
      leaving.current.delete(reply.threadId);
    }
    refreshDrafts(queryClient);
    showToast('Koncept uložený');
  };
  return { startReply, saveReplyDraft };
};
