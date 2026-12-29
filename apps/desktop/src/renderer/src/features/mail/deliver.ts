import { type MailClient, UserFacingError } from '@relay/client';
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
import type { AnnounceStart } from './send-attempt';

export interface Delivery {
  readonly content: DraftContent;
  readonly draftId: DraftId | null;
  readonly messageIdHeader: string | null;
  readonly scheduledAt?: Date;
}

const LEFT_ATTACHMENTS =
  'Prílohy ostali v pôvodnom koncepte, pridaj ich do tohto mailu znova a pošli ho';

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
  { content, draftId, messageIdHeader, scheduledAt }: Delivery,
  announceStart: AnnounceStart,
): Promise<SendResponse> => {
  const at = scheduledAt?.toISOString();
  if (draftId === null) {
    announceStart(messageIdHeader);
    return client.send({
      source: 'inline',
      draft: content,
      scheduledAt: at,
      messageIdHeader: messageIdHeader ?? undefined,
    });
  }
  const { attachments } = await client.updateDraft(draftId, withoutAttachments(content));
  if (attachments.length < content.attachments.length) {
    throw new UserFacingError(LEFT_ATTACHMENTS);
  }
  announceStart(null);
  return client.send({ source: 'draft', draftId, scheduledAt: at });
};
