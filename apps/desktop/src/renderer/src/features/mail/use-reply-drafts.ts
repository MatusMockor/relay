import { queryKeys } from '@relay/client/react';
import type { AccountId, Draft, ThreadId } from '@relay/shared';
import { useQueryClient } from '@tanstack/react-query';
import { setUi, useUiStore } from '../../state/ui-store';
import { isLeavingEditor } from '../../state/unsaved-work';
import { openThread } from './navigation';
import { isUncertainDraft } from './returned-sends';
import { isSimpleReply, restoredReply, showDraft } from './show-draft';
import { useOpenDraft } from './use-open-draft';
import { keepsWritten, useReplySaving } from './use-reply-saving';

export const useReplyDrafts = () => {
  const queryClient = useQueryClient();
  const { openDraft } = useOpenDraft();
  const { leftOn, saveReplyDraft, supersedeSave } = useReplySaving();
  const startReply = (threadId: ThreadId, accountId: AccountId, text?: string) => {
    const { reply } = useUiStore.getState();
    openThread(threadId);
    if (reply?.threadId === threadId) {
      return;
    }
    const left = leftOn(threadId, text);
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
  return { startReply, saveReplyDraft, supersedeSave };
};
