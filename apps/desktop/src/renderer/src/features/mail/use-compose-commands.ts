import { composeOverlay } from '../../state/compose-overlay';
import { DEFAULT_UNDO_SEND_MS, describeSendFailure, describeWhen } from '@relay/client';
import { useClient } from '@relay/client/react';
import type { DraftContent, DraftId, MailAccount, ThreadDetail } from '@relay/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useAppContext } from '../../data/hooks/services-context';
import { guardSession } from '../../session/session-guard';
import { createDraftWriter, type DraftWriter } from '../../state/draft-writer';
import { holdUntilDone } from '../../state/hold-until-done';
import { showFailure, showToast } from '../../state/toast-store';
import { type ComposeInit, setUi, type StoredReply, useUiStore } from '../../state/ui-store';
import { writtenText } from '../../state/unsaved-text';
import type { ListItem } from './list-items';
import { backToList, openListItem, openThread } from './navigation';
import { neighborOf } from './selection';
import { chosenMessageId, deliver } from './deliver';
import { returnCancelledSend } from './cancelled-send';
import { type AnnounceMessageId, queueSend } from './queue-send';
import { replyContent, storedReplyOf } from './reply-content';
import { refreshDrafts } from './refresh-drafts';
import { useReplyDrafts } from './use-reply-drafts';

const UNSENT_BEFORE_LOGOUT = 'Správu sa nepodarilo odoslať pred odhlásením';

export interface ReplySendInput {
  readonly detail: ThreadDetail;
  readonly text: string;
  readonly account: MailAccount;
  readonly accounts: readonly MailAccount[];
  readonly writer: DraftWriter;
  readonly stored?: StoredReply;
}

export const useComposeCommands = (items: readonly ListItem[]) => {
  const client = useClient();
  const queryClient = useQueryClient();
  const sameSession = guardSession(client);
  const replyDrafts = useReplyDrafts();
  const undoMs = useAppContext().undoSendMs ?? DEFAULT_UNDO_SEND_MS;
  const refresh = () => {
    refreshDrafts(queryClient);
  };
  const fail = (content: DraftContent, writer: DraftWriter) => async (error: unknown) => {
    const kept = await writer.save(content).then(
      () => true,
      () => false,
    );
    if (!sameSession()) {
      showFailure(UNSENT_BEFORE_LOGOUT);
      return kept;
    }
    refresh();
    const { message, detail } = describeSendFailure(error);
    showFailure(`${message}${kept ? ' Správa ostala v Konceptoch.' : ''}`, detail);
    return kept;
  };
  const inSession = <T>(
    writer: DraftWriter,
    work: (draftId: DraftId | null) => Promise<T>,
  ): Promise<T> =>
    writer.inTurn((draftId) =>
      sameSession() ? work(draftId) : Promise.reject(new Error(UNSENT_BEFORE_LOGOUT)),
    );
  const sendThrough =
    (writer: DraftWriter, content: DraftContent) => (announce: AnnounceMessageId) =>
      inSession(writer, (draftId) => {
        const messageIdHeader = draftId === null ? chosenMessageId(queryClient, content) : null;
        announce(messageIdHeader);
        return deliver(client, { content, draftId, messageIdHeader });
      });
  const sendReply = (input: ReplySendInput) => {
    const { detail, text, account, accounts, writer } = input;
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
      content,
      writer,
      send: sendThrough(writer, content),
      afterSent: async () => {
        await client.applyThreadAction(threadId, { type: 'archive' }).catch(() => undefined);
        refresh();
      },
      onFailure: fail(content, writer),
      onUndo: () => {
        returnCancelledSend(refresh, {
          content,
          writer,
          sameSession,
          editorBusy: () => useUiStore.getState().reply !== null,
          reopen: () => {
            openThread(threadId);
            setUi({
              reply: {
                threadId,
                accountId: account.id,
                text,
                draftId: writer.current(),
                writer,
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
    const writer = init.writer ?? createDraftWriter(client, queryClient, init.draftId ?? null);
    if (scheduledAt !== null) {
      const failed = fail(content, writer);
      const settled = inSession(writer, (draftId) =>
        deliver(client, { content, draftId, messageIdHeader: null }, scheduledAt),
      )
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
        .catch(async (error: unknown) => {
          if (!(await failed(error))) {
            throw error;
          }
        });
      holdUntilDone({ ...writtenText(content), stage: 'sending' }, settled, writer);
      return;
    }
    queueSend({
      undoMs,
      sameSession,
      sending: `Odosiela sa ${name}`.trim(),
      sent: `Odoslané ${name}`.trim(),
      content,
      writer,
      send: sendThrough(writer, content),
      afterSent: refresh,
      onFailure: fail(content, writer),
      onUndo: () => {
        returnCancelledSend(refresh, {
          content,
          writer,
          sameSession,
          editorBusy: () => useUiStore.getState().overlay?.kind === 'compose',
          reopen: () => {
            setUi({
              overlay: composeOverlay({
                ...init,
                writer,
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
  return { ...replyDrafts, sendReply, sendNew };
};

export type ComposeCommands = ReturnType<typeof useComposeCommands>;
