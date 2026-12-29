import { type MailClient, MailClientError } from '@relay/client';
import type { Draft, DraftContent, RecoveryCopy } from '@relay/shared';
import { withoutAttachments } from '../../compose/compose-start';
import { draftOfCopy, isKept, isSameText, isUntouched } from './kept-text';

export const wasSent = async (
  client: MailClient,
  { content, messageIdHeader }: RecoveryCopy,
): Promise<boolean> => {
  if (messageIdHeader === null) {
    return false;
  }
  const { accountId } = content;
  return client.lookupSentMail({ accountId, messageIdHeader }).then(
    ({ status }) => status === 'sent',
    () => false,
  );
};

const withoutThread = (content: DraftContent): DraftContent => ({
  ...content,
  inReplyToThreadId: null,
  inReplyToMessageId: null,
});

const createSeparate = async (client: MailClient, content: DraftContent): Promise<Draft> => {
  const separate = { ...content, attachments: [] };
  try {
    return await client.createDraft(separate);
  } catch (error) {
    if (error instanceof MailClientError && error.code === 'not_found') {
      return client.createDraft(withoutThread(separate));
    }
    throw error;
  }
};

export const restoreCopy = async (
  client: MailClient,
  copy: RecoveryCopy,
  isBeingEdited: (draft: Draft) => boolean,
): Promise<Draft | undefined> => {
  const drafts = await client.listDrafts();
  if (isKept(copy, drafts)) {
    return drafts.find((draft) => isSameText(draft, copy.content));
  }
  if (await wasSent(client, copy)) {
    return undefined;
  }
  const draft = draftOfCopy(copy, drafts);
  if (draft !== undefined && isUntouched(copy, draft) && !isBeingEdited(draft)) {
    return client.updateDraft(draft.id, withoutAttachments(copy.content));
  }
  return createSeparate(client, copy.content);
};
