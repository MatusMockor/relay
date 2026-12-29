import { composeOverlay } from '../../state/compose-overlay';
import { DEFAULT_UNDO_SEND_MS, describeSendFailure, describeWhen } from '@relay/client';
import { queryKeys, useClient } from '@relay/client/react';
import type {
  AccountId,
  Draft,
  DraftContent,
  DraftId,
  MailAccount,
  ThreadDetail,
  ThreadId,
} from '@relay/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useAppContext } from '../../data/hooks/services-context';
import { guardSession } from '../../session/session-guard';
import { showFailure, showToast } from '../../state/toast-store';
import { type ComposeInit, setUi, type StoredReply, useUiStore } from '../../state/ui-store';
import type { ListItem } from './list-items';
import { backToList, openListItem, openThread } from './navigation';
import { withoutAttachments } from '../compose/compose-start';
import { neighborOf } from './selection';
import { deliver, keepAsDraft } from './deliver';
import { returnCancelledSend } from './cancelled-send';
import { queueSend } from './queue-send';
import { replyContent, storedReplyOf } from './reply-content';
import { returnedSendOf } from './returned-sends';
import { isSimpleReply, restoredReply, showDraft } from './show-draft';

const UNSENT_BEFORE_LOGOUT = 'Správu sa nepodarilo odoslať pred odhlásením';

export interface ReplySendInput {
  readonly detail: ThreadDetail;
  readonly text: string;
  readonly account: MailAccount;
  readonly accounts: readonly MailAccount[];
  readonly draftId: string | null;
  readonly stored?: StoredReply;
}

export const useComposeCommands = (items: readonly ListItem[]) => {
  const client = useClient();
  const queryClient = useQueryClient();
  const sameSession = guardSession(client);
  const undoMs = useAppContext().undoSendMs ?? DEFAULT_UNDO_SEND_MS;
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.drafts() });
    void queryClient.invalidateQueries({ queryKey: queryKeys.threadLists() });
    void queryClient.invalidateQueries({ queryKey: queryKeys.scheduled() });
  };
  const fail = (content: DraftContent, draftId: string | null) => async (error: unknown) => {
    const kept = await keepAsDraft(client, content, draftId).then(
      () => true,
      () => false,
    );
    if (!sameSession()) {
      showFailure(UNSENT_BEFORE_LOGOUT);
      return;
    }
    refresh();
    const { message, detail } = describeSendFailure(error);
    showFailure(`${message}${kept ? ' Správa ostala v Konceptoch.' : ''}`, detail);
  };
  const startReply = (threadId: ThreadId, accountId: AccountId, text?: string) => {
    const { reply } = useUiStore.getState();
    openThread(threadId);
    if (reply?.threadId === threadId) {
      setUi({ reply: { ...reply, text: text ?? reply.text } });
      return;
    }
    const draft = queryClient
      .getQueryData<Draft[]>(queryKeys.drafts())
      ?.find((item) => item.inReplyToThreadId === threadId);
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
    if (reply.text.trim() === '') {
      if (reply.draftId !== null) {
        await client.deleteDraft(reply.draftId as DraftId);
        refresh();
      }
      return;
    }
    const content = replyContent({ detail, account, accounts, ...reply });
    try {
      await (reply.draftId === null
        ? client.createDraft(content)
        : client.updateDraft(reply.draftId as DraftId, withoutAttachments(content)));
    } catch (error) {
      setUi((state) =>
        state.reply === null
          ? {
              reply: { ...reply, busy: false, aiOpen: false },
              openThreadId: state.openThreadId ?? reply.threadId,
              openConversationId: null,
            }
          : {},
      );
      throw error;
    }
    refresh();
    showToast('Koncept uložený');
  };
  const sendReply = (input: ReplySendInput) => {
    const { detail, text, account, accounts, draftId } = input;
    const content = replyContent(input);
    const threadId = detail.thread.id;
    const next = neighborOf(items, threadId);
    setUi({ reply: null });
    if (!openListItem(next)) {
      backToList();
    }
    const via = accounts.length > 1 ? ` z ${account.email}` : '';
    queueSend({
      undoMs,
      sameSession,
      sending: `Odosiela sa${via}`,
      sent: `Odoslané${via}`,
      send: () => deliver(client, content, draftId),
      keep: () => keepAsDraft(client, content, draftId),
      returned: returnedSendOf(content, draftId),
      afterSent: async () => {
        await client.applyThreadAction(threadId, { type: 'archive' }).catch(() => undefined);
        refresh();
      },
      onFailure: fail(content, draftId),
      onUndo: () => {
        returnCancelledSend(client, refresh, {
          content,
          draftId,
          sameSession,
          editorBusy: () => useUiStore.getState().reply !== null,
          reopen: () => {
            openThread(threadId);
            setUi({
              reply: {
                threadId,
                accountId: account.id,
                text,
                draftId,
                stored: storedReplyOf(content),
                aiOpen: false,
                busy: false,
              },
            });
          },
        });
      },
    });
  };
  const sendNew = (content: DraftContent, init: ComposeInit, scheduledAt: Date | null) => {
    if (!sameSession()) {
      showFailure(UNSENT_BEFORE_LOGOUT);
      return;
    }
    const name = content.to[0]?.name ?? content.to[0]?.email ?? '';
    if (scheduledAt !== null) {
      void deliver(client, content, init.draftId ?? null, scheduledAt)
        .then((result) => {
          if (!sameSession()) {
            return;
          }
          refresh();
          showToast(`Odošle sa ${describeWhen(scheduledAt, new Date()).phrase}`, {
            undo: () => {
              if (result.status === 'scheduled') {
                void client.cancelScheduled(result.scheduledSend.id).then(refresh);
              }
            },
          });
        })
        .catch(fail(content, init.draftId ?? null));
      return;
    }
    const draftId = init.draftId ?? null;
    queueSend({
      undoMs,
      sameSession,
      sending: `Odosiela sa ${name}`.trim(),
      sent: `Odoslané ${name}`.trim(),
      send: () => deliver(client, content, draftId),
      keep: () => keepAsDraft(client, content, draftId),
      returned: returnedSendOf(content, draftId),
      afterSent: refresh,
      onFailure: fail(content, draftId),
      onUndo: () => {
        returnCancelledSend(client, refresh, {
          content,
          draftId,
          sameSession,
          editorBusy: () => useUiStore.getState().overlay?.kind === 'compose',
          reopen: () => {
            setUi({
              overlay: composeOverlay({
                ...init,
                to: content.to,
                cc: content.cc,
                bcc: content.bcc,
                forward: undefined,
                subject: content.subject,
                body: content.body,
                attachments: content.attachments,
                accountId: content.accountId,
              }),
            });
          },
        });
      },
    });
  };
  return { startReply, saveReplyDraft, sendReply, sendNew };
};

export type ComposeCommands = ReturnType<typeof useComposeCommands>;
