import { queryKeys } from '@relay/client/react';
import { type MailAccount, MessageIdHeaderSchema, messageIdHeaderFor } from '@relay/shared';
import type { QueryClient } from '@tanstack/react-query';
import type { UnsavedText } from '../../state/unsaved-work';

const chosenMessageId = (queryClient: QueryClient, { content }: UnsavedText): string | null => {
  const sender = queryClient
    .getQueryData<MailAccount[]>(queryKeys.accounts())
    ?.find(({ id }) => id === content.accountId);
  if (sender === undefined) {
    return null;
  }
  const header = MessageIdHeaderSchema.safeParse(
    messageIdHeaderFor(sender.email, (bytes) => crypto.getRandomValues(bytes)),
  );
  return header.success ? header.data : null;
};

export const sendingText = (queryClient: QueryClient, text: UnsavedText): UnsavedText => ({
  ...text,
  stage: 'sending',
  messageIdHeader: text.draftId === null ? chosenMessageId(queryClient, text) : null,
});
