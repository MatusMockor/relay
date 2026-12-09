import { DEFAULT_UNDO_SEND_MS, DeferredQueue } from '@relay/client';
import { mailSubjectOf, type OutgoingMail, replySession } from '@relay/client/mobile';
import { afterDelivery, repliedThread } from '@relay/client/react';
import { act } from '@testing-library/react';
import { deliverMail } from './deliver-mail';
import type { CompletionWorld } from './task-completion-world';

const SENDING_CARD = 'Odosielam mail...';
export const REPLY_ABOUT = 'Odoslanie mailu, ';

export interface QueuedReply {
  readonly deliver: () => Promise<void>;
}

export const queueReply = async ({
  base,
  client,
  queryClient,
  toasts,
  thread,
}: CompletionWorld): Promise<QueuedReply> => {
  const queue = new DeferredQueue();
  const detail = await base.getThread(thread.id);
  const session = replySession(detail, await base.listAccounts());
  const mail: OutgoingMail = {
    session: { ...session, content: { ...session.content, body: 'Pozriem sa na to' } },
    thread: { threadId: thread.id, origin: 'tasks' },
  };
  const replied = repliedThread(queryClient, client, thread.id);
  const card = { id: 0 };
  const pending = queue.enqueue(DEFAULT_UNDO_SEND_MS, async () => {
    toasts.close(card.id);
    await afterDelivery(client, queryClient, await deliverMail(client, mail, null), replied);
  });
  card.id = toasts.show(SENDING_CARD, {
    durationMs: null,
    pinned: true,
    action: {
      label: 'Späť',
      about: `${REPLY_ABOUT}${mailSubjectOf(mail)}`,
      run: () => {
        pending.cancel();
      },
    },
  });
  return {
    deliver: () =>
      act(async () => {
        await queue.flushAll();
      }),
  };
};
