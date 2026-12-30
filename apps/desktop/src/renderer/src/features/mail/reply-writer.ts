import type { MailClient } from '@relay/client';
import type { QueryClient } from '@tanstack/react-query';
import { createDraftWriter, type DraftWriter } from '../../state/draft-writer';
import { type ReplyState, setUi } from '../../state/ui-store';

export const replyWriter = (
  client: MailClient,
  queryClient: QueryClient,
  reply: ReplyState,
): DraftWriter => {
  if (reply.writer !== undefined) {
    return reply.writer;
  }
  const writer = createDraftWriter(client, queryClient, reply.opened ?? null);
  setUi((state) =>
    state.reply?.threadId === reply.threadId && state.reply.writer === undefined
      ? { reply: { ...state.reply, writer } }
      : {},
  );
  return writer;
};
