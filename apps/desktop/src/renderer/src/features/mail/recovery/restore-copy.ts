import { type MailClient, MailClientError } from '@relay/client';
import type { Draft, DraftContent, RecoveryCopy } from '@relay/shared';
import { draftOfCopy } from './draft-of-copy';
import { keptDraftOf } from './kept-text';
import { sendStateOf } from './send-state';

const createSeparate = async (client: MailClient, content: DraftContent): Promise<Draft> => {
  try {
    return await client.createDraft(content);
  } catch (error) {
    if (error instanceof MailClientError && error.code === 'not_found') {
      return client.createDraft({ ...content, inReplyToThreadId: null, inReplyToMessageId: null });
    }
    throw error;
  }
};

export const restoreCopy = async (
  client: MailClient,
  copy: RecoveryCopy,
): Promise<Draft | undefined> => {
  const kept = keptDraftOf(copy, await client.listDrafts());
  if (kept !== undefined) {
    return kept;
  }
  if (copy.stage === 'sending' && (await sendStateOf(client, copy)) === 'sent') {
    return undefined;
  }
  return createSeparate(client, draftOfCopy(copy.content));
};
