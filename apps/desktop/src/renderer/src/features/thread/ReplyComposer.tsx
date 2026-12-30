import {
  describeError,
  entriesOf,
  messageProblem,
  replyRecipients,
  replySubject,
} from '@relay/client';
import { useClient } from '@relay/client/react';
import type { ThreadDetail } from '@relay/shared';
import { Avatar, Button, Spark } from '@relay/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { MOD } from '../../lib/platform-keys';
import { SendHint } from '../compose/SendHint';
import { AI_BUSY } from '../compose/compose-validation';
import { showToast } from '../../state/toast-store';
import { type ReplyState, setUi, useUiStore } from '../../state/ui-store';
import { writtenText } from '../../state/unsaved-text';
import { useUnsavedWork } from '../../state/use-unsaved-work';
import { rewriteText } from '../ai/run-ai';
import { AiBar, BusyOverlay } from '../compose/AiBar';
import { useMailActions } from '../mail/MailActionsProvider';
import { closeReply } from '../mail/leaving-reply';
import { replyContent } from '../mail/reply-content';
import { replyWriter } from '../mail/reply-writer';
import { useBackGuard } from '../mail/use-back-guard';
import { useKeptReply } from '../mail/use-kept-reply';
import { isSenderGone, SENDER_GONE, senderProblem } from '../mail/sender';
import { useAccountsModel } from '../mail/use-accounts-model';
import { ReplySender } from './ReplySender';

const patchReply = (patch: Partial<ReplyState>) => {
  setUi((state) => ({ reply: state.reply === null ? null : { ...state.reply, ...patch } }));
};

let rewriteRun = 0;

const finishRewrite = (
  run: number,
  threadId: ReplyState['threadId'],
  patch: Partial<ReplyState>,
) => {
  setUi((state) =>
    run === rewriteRun && state.reply?.threadId === threadId && state.reply.busy
      ? { reply: { ...state.reply, ...patch, busy: false } }
      : {},
  );
};

export function ReplyComposer({
  detail,
  reply,
}: {
  readonly detail: ThreadDetail;
  readonly reply: ReplyState;
}) {
  const actions = useMailActions();
  const client = useClient();
  const queryClient = useQueryClient();
  const model = useAccountsModel();
  const ref = useRef<HTMLTextAreaElement>(null);
  const account = model.byId.get(reply.accountId);
  const recipients =
    reply.stored?.to ?? replyRecipients(detail, new Set(model.accounts.map((item) => item.email)));
  const recipient = recipients[0];
  const sending = useRef(false);
  const recipientName = recipient?.name ?? recipient?.email ?? '';
  useEffect(() => {
    const area = ref.current;
    if (area === null || reply.aiOpen) {
      return;
    }
    area.focus();
    area.setSelectionRange(area.value.length, area.value.length);
  }, [reply.aiOpen, reply.busy]);
  useKeptReply(async (left) => {
    await actions.compose
      .saveReplyDraft({
        reply: left,
        detail,
        accounts: model.accounts,
        senderGone: isSenderGone(model, left.accountId),
      })
      .catch((error: unknown) => {
        showToast(`Odpoveď sa nepodarilo uložiť: ${describeError(error)}`);
      });
  });
  useBackGuard(closeReply);
  const { threadId } = reply;
  useUnsavedWork({
    text: () => {
      const current = useUiStore.getState().reply;
      if (current?.threadId !== threadId || current.text.trim() === '') {
        return null;
      }
      const content = replyContent({
        detail,
        account: { id: current.accountId },
        accounts: model.accounts,
        ...current,
      });
      const { isSaved } = replyWriter(client, queryClient, current);
      return isSaved(content) && !isSenderGone(model, current.accountId)
        ? null
        : writtenText(content);
    },
    save: ({ content }) => {
      const current = useUiStore.getState().reply;
      const own = current?.threadId === threadId ? current : reply;
      if (isSenderGone(model, content.accountId)) {
        return Promise.reject(new Error(SENDER_GONE));
      }
      return replyWriter(client, queryClient, own).save(content);
    },
    draftId: () => {
      const current = useUiStore.getState().reply;
      return current?.writer?.current() ?? current?.draftId ?? null;
    },
    copyable: () => !isSenderGone(model, useUiStore.getState().reply?.accountId ?? reply.accountId),
  });
  const send = () => {
    if (sending.current) {
      return;
    }
    if (account === undefined) {
      showToast(senderProblem(model, reply.accountId) ?? SENDER_GONE);
      return;
    }
    if (reply.busy) {
      showToast(AI_BUSY);
      return;
    }
    const problem = messageProblem({ to: entriesOf(recipients), cc: [], bcc: [] });
    if (problem !== null) {
      showToast(problem);
      return;
    }
    sending.current = true;
    actions.compose.sendReply({
      detail,
      text: reply.text,
      account,
      accounts: model.accounts,
      writer: replyWriter(client, queryClient, reply),
      stored: reply.stored,
    });
  };
  const rewrite = (instruction: string) => {
    if (reply.busy) {
      return;
    }
    rewriteRun += 1;
    const run = rewriteRun;
    const base =
      reply.text.trim() === ''
        ? (detail.replySuggestions[0]?.body ??
          'Ahoj, ďakujem za správu. Pozriem sa na to a ozvem sa.')
        : reply.text;
    patchReply({ aiOpen: false, busy: true });
    rewriteText(client, base, instruction === '' ? 'vylepšiť' : instruction)
      .then((text) => {
        finishRewrite(run, threadId, { text });
      })
      .catch((error: unknown) => {
        finishRewrite(run, threadId, {});
        showToast(`AI nedokončila úpravu: ${describeError(error)}`);
      });
  };
  return (
    <div className={`cmp${reply.busy ? ' busy' : ''}`} id="cmp">
      <div className="cmp-h">
        <span>Pre</span>
        <span className="to-chip">
          <Avatar name={recipientName} seed={recipient?.email} size="sm" />
          <span className="to-n" title={recipientName}>
            {recipientName}
          </span>
        </span>
        <ReplySender
          accountId={reply.accountId}
          onPick={(accountId) => {
            patchReply({ accountId });
          }}
        />
        <span className="s">{reply.stored?.subject ?? replySubject(detail.thread.subject)}</span>
      </div>
      <div className="cmp-b">
        <textarea
          ref={ref}
          id="cmp-t"
          rows={4}
          placeholder="Napíš odpoveď…"
          aria-label="Odpoveď"
          readOnly={reply.busy}
          value={reply.text}
          onChange={(event) => {
            patchReply({ text: event.target.value });
          }}
          onKeyDown={(event) => {
            const mod = event.metaKey || event.ctrlKey;
            if (event.key === 'Escape') {
              event.preventDefault();
              closeReply();
              return;
            }
            if (mod && event.key === 'Enter') {
              event.preventDefault();
              if (!event.repeat) {
                send();
              }
              return;
            }
            if (mod && event.key.toLowerCase() === 'j') {
              event.preventDefault();
              patchReply({ aiOpen: !reply.aiOpen });
            }
          }}
        />
        {reply.busy ? <BusyOverlay label="Upravujem…" /> : null}
      </div>
      {reply.aiOpen ? (
        <AiBar
          placeholder="Ako upraviť?"
          chips={['kratšie', 'formálnejšie', 'pridať termín']}
          onRun={rewrite}
          onClose={() => {
            patchReply({ aiOpen: false });
          }}
        />
      ) : null}
      <div className="cmp-f">
        <Button
          variant="ghost"
          title={`Prepíše koncept podľa pokynu (${MOD}J)`}
          onClick={() => {
            patchReply({ aiOpen: !reply.aiOpen });
          }}
        >
          <Spark />
          Upraviť s AI
        </Button>
        <span className="sp" />
        <Button title="Uložiť ako koncept (Esc)" onClick={closeReply}>
          Zavrieť
        </Button>
        <Button variant="primary" onClick={send} title={`Odoslať (${MOD}Enter)`}>
          Odoslať
          <SendHint />
        </Button>
      </div>
    </div>
  );
}
