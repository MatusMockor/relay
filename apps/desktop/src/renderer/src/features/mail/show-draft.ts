import type { Draft, ThreadId } from '@relay/shared';
import { composeOverlay } from '../../state/compose-overlay';
import { type ReplyState, setUi } from '../../state/ui-store';
import { openThread } from './navigation';
import { storedReplyOf } from './reply-content';
import { settleReturned } from './returned-store';

export const isSimpleReply = ({ to, cc, bcc, attachments }: Draft): boolean =>
  to.length === 1 && cc.length === 0 && bcc.length === 0 && attachments.length === 0;

export const restoredReply = (threadId: ThreadId, draft: Draft): ReplyState => ({
  threadId,
  accountId: draft.accountId,
  text: draft.body,
  draftId: draft.id,
  opened: draft,
  stored: storedReplyOf(draft),
  aiOpen: false,
  busy: false,
});

export const showDraft = (draft: Draft): void => {
  settleReturned((send) => send.draftId === draft.id);
  const threadId = draft.inReplyToThreadId;
  if (threadId !== null && isSimpleReply(draft)) {
    openThread(threadId);
    setUi({ reply: restoredReply(threadId, draft) });
    return;
  }
  setUi({
    reply: null,
    overlay: composeOverlay({
      draftId: draft.id,
      opened: draft,
      to: draft.to,
      cc: draft.cc,
      bcc: draft.bcc,
      subject: draft.subject,
      body: draft.body,
      attachments: draft.attachments,
      accountId: draft.accountId,
      inReplyToThreadId: threadId ?? undefined,
      inReplyToMessageId: draft.inReplyToMessageId ?? undefined,
    }),
  });
};
