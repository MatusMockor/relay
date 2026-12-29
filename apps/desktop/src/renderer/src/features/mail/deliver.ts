import type { MailClient } from '@relay/client';
import type { Draft, DraftContent, DraftId, SendResponse } from '@relay/shared';
import type { UnsavedText } from '../../state/unsaved-work';
import { withoutAttachments } from '../compose/compose-start';

export const deliver = async (
  client: MailClient,
  { content, draftId, messageIdHeader }: UnsavedText,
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

export const keepAsDraft = (
  client: MailClient,
  content: DraftContent,
  draftId: string | null,
): Promise<Draft> =>
  draftId === null
    ? client.createDraft(content)
    : client.updateDraft(draftId as DraftId, withoutAttachments(content));
