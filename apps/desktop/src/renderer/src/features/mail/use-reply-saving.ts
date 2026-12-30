import { useClient } from '@relay/client/react';
import type { MailAccount, ThreadDetail, ThreadId } from '@relay/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { useAppContext } from '../../data/hooks/services-context';
import { guardSession } from '../../session/session-guard';
import type { DraftWriter } from '../../state/draft-writer';
import { holdUntilDone } from '../../state/hold-until-done';
import { showFailure, showToast } from '../../state/toast-store';
import { type ReplyState, setUi, useUiStore } from '../../state/ui-store';
import { writtenText } from '../../state/unsaved-text';
import { areRepliesEnding, onceReplyClosed } from './leaving-reply';
import { keepCopy } from './recovery/keep-copy';
import { refreshDrafts } from './refresh-drafts';
import { isPlainReply, replyContent } from './reply-content';
import { replyWriter } from './reply-writer';
import { SENDER_GONE } from './sender';

export interface LeftReply {
  readonly reply: ReplyState;
  readonly detail: ThreadDetail;
  readonly accounts: readonly MailAccount[];
  readonly senderGone: boolean;
}

const UNKEPT = 'Rozpísanú odpoveď sa pri ukončení relácie nepodarilo uložiť';

export const keepsWritten = (written: string, text: string | undefined): boolean =>
  text === undefined || written.trim() === '' || written.trim() === text.trim();

const isErased = ({ text, opened }: ReplyState): boolean =>
  text.trim() === '' && opened?.body.trim() !== '';

const withoutSender = ({ current }: DraftWriter): Pick<DraftWriter, 'current' | 'save'> => ({
  current,
  save: () => Promise.reject(new Error(SENDER_GONE)),
});

const isOpenIn = (writer: DraftWriter): boolean => useUiStore.getState().reply?.writer === writer;

export const useReplySaving = () => {
  const client = useClient();
  const queryClient = useQueryClient();
  const { recoveryCopies } = useAppContext().platform;
  const sameSession = guardSession(client);
  const leaving = useRef(new Map<DraftWriter, ReplyState>());
  const leftOn = (threadId: ThreadId, text: string | undefined): ReplyState | undefined =>
    [...leaving.current.values()].findLast(
      (left) => left.threadId === threadId && keepsWritten(left.text, text),
    );
  const supersedeSave = (writer: DraftWriter) => {
    leaving.current.delete(writer);
  };
  const returnToEditor = (left: ReplyState, release: () => void) => {
    onceReplyClosed(() => {
      if (!sameSession()) {
        showFailure(UNKEPT);
        return;
      }
      release();
      setUi({ reply: left, openThreadId: left.threadId, openConversationId: null });
    });
  };
  const saveReplyDraft = async ({ reply, detail, accounts, senderGone }: LeftReply) => {
    const writer = replyWriter(client, queryClient, reply);
    const account = { id: reply.accountId };
    const parts = { ...reply, detail, account, accounts };
    const content = replyContent(parts);
    if (!senderGone && writer.isSaved(content)) {
      return;
    }
    if (isErased(reply) && isPlainReply(parts)) {
      supersedeSave(writer);
      const settled = await writer.remove(({ attachments }) => attachments.length > 0);
      refreshDrafts(queryClient);
      if (settled) {
        return;
      }
    }
    if (reply.text.trim() === '' && senderGone) {
      return;
    }
    const target = senderGone ? withoutSender(writer) : writer;
    const saving = target.save(content);
    const release = holdUntilDone(writtenText(content), saving, target, !senderGone);
    const left = { ...reply, writer, busy: false, aiOpen: false };
    leaving.current.delete(writer);
    leaving.current.set(writer, left);
    try {
      await saving;
    } catch (error) {
      if (leaving.current.get(writer) !== left) {
        release();
        return;
      }
      supersedeSave(writer);
      const ending = areRepliesEnding() || !sameSession();
      const replaced = useUiStore.getState().reply !== null && !isOpenIn(writer);
      const kept =
        (ending || replaced) &&
        !senderGone &&
        (await keepCopy(recoveryCopies, writtenText(content)));
      if (kept || isOpenIn(writer)) {
        release();
      }
      if (kept && ending) {
        return;
      }
      if (!sameSession()) {
        showFailure(UNKEPT);
        return;
      }
      if (!kept && !isOpenIn(writer)) {
        returnToEditor(left, release);
      }
      throw error;
    }
    if (leaving.current.get(writer) === left) {
      supersedeSave(writer);
    }
    if (!sameSession()) {
      return;
    }
    refreshDrafts(queryClient);
    showToast('Koncept uložený');
  };
  return { leftOn, saveReplyDraft, supersedeSave };
};
