import type { MailClient } from '@relay/client';
import { queryKeys } from '@relay/client/react';
import {
  type DraftContent,
  type DraftId,
  type MailAccount,
  MessageIdHeaderSchema,
  messageIdHeaderFor,
  type SendResponse,
} from '@relay/shared';
import type { QueryClient } from '@tanstack/react-query';
import { withoutAttachments } from '../../state/draft-writer';

export interface Delivery {
  readonly content: DraftContent;
  readonly draftId: DraftId | null;
  readonly messageIdHeader: string | null;
}

export const chosenMessageId = (
  queryClient: QueryClient,
  { accountId }: DraftContent,
): string | null => {
  const sender = queryClient
    .getQueryData<MailAccount[]>(queryKeys.accounts())
    ?.find(({ id }) => id === accountId);
  if (sender === undefined) {
    return null;
  }
  const header = MessageIdHeaderSchema.safeParse(
    messageIdHeaderFor(sender.email, (bytes) => crypto.getRandomValues(bytes)),
  );
  return header.success ? header.data : null;
};

export const deliver = async (
  client: MailClient,
  { content, draftId, messageIdHeader }: Delivery,
  scheduledAt?: Date,
): Promise<SendResponse> => {
  const at = scheduledAt?.toISOString();
  if (draftId === null) {
    return client.send({
      source: 'inline',
      draft: content,
      scheduledAt: at,
      messageIdHeader: messageIdHeader ?? undefined,
    });
  }
  await client.updateDraft(draftId, withoutAttachments(content));
  return client.send({ source: 'draft', draftId, scheduledAt: at });
};
